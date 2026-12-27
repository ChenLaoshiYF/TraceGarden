// Local firmware workstation. Only selected, compiled source can be written.
// The renderer cannot supply a path, a command line or an uploader executable.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Ports;
using System.Linq;
using System.Management;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace TraceGarden {
    internal sealed class Firmware40 : IDisposable {
        public sealed class Request {
            public int id {get;set;}
            public string op {get;set;}
            public string board {get;set;}
            public string port {get;set;}
            public string identity {get;set;}
            public string code {get;set;}
            public string proof {get;set;}
            public int baud {get;set;}
        }
        sealed class Output {
            public string Path, Board, Source, Proof;
        }
        sealed class Status {
            public string Log="";
            public bool Ok;
        }
        public sealed class Port {
            public string name, title, identity;
        }

        static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);
        static readonly string Worker = System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"TraceGarden.Build.exe");
        static readonly string Base = System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"TraceGarden","Build");
        static readonly Regex Id = new Regex("^[a-zA-Z0-9_-]{1,64}\\z");
        static readonly Regex Com = new Regex("^COM[1-9][0-9]{0,3}\\z");
        readonly Form owner;
        readonly bool testing;
        readonly Action<object> send;
        readonly Dictionary<string,string[]> targets = new Dictionary<string,string[]>();
        readonly JavaScriptSerializer serializer = new JavaScriptSerializer { MaxJsonLength=4*1024*1024 };
        readonly object gate = new object();
        bool busy,cancelled,disposed;
        IntPtr processGroup;
        [DllImport("kernel32.dll", CharSet=CharSet.Unicode)]
        static extern IntPtr CreateJobObject(IntPtr attributes,string name);
        [DllImport("kernel32.dll")]static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
        [DllImport("kernel32.dll")]static extern bool TerminateJobObject(IntPtr job,uint code);
        [DllImport("kernel32.dll")]static extern bool CloseHandle(IntPtr h);
        Output last;
        SerialPort monitor;
        public bool Uploading {get;private set;}
        public Firmware40(Form window, bool test, Action<object> push) {
            owner=window;testing=test;send=push;
            using(var stream=typeof(Firmware40).Assembly.GetManifestResourceStream("Targets.tsv"))
            using(var rd=new StreamReader(stream,Utf8)) {
                string row;
                while((row=rd.ReadLine())!=null){
                    string[] f=row.Split('\t');
                    if(f.Length!=5||!Id.IsMatch(f[0]))throw new InvalidDataException("开发板配置损坏");
                    targets.Add(f[0],f);
                }
            }
        }

        static string Hash(byte[] bytes) {
            using(var sha=SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-","").ToLowerInvariant();
        }
        static string Signature(Output job) {
            var manifest = new StringBuilder(job.Board+"\n"+job.Source+"\n");
            var folder = new DirectoryInfo(Path.Combine(job.Path,".pio","build","tracegarden"));
            var files = folder.GetFiles().Where(f=>new[]{".elf",".hex",".bin",".json"}.Contains(f.Extension.ToLowerInvariant()))
                .Concat(new[]{new FileInfo(Path.Combine(job.Path,"src","main.ino")),new FileInfo(Path.Combine(job.Path,"platformio.ini"))})
                .OrderBy(f=>f.Name,StringComparer.Ordinal);
            bool payload=false;
            using(var sha=SHA256.Create()){
                foreach(var file in files) {
                    if(!file.Exists || file.Length==0 || file.Length>128L*1024*1024 || (file.Attributes&FileAttributes.ReparsePoint)!=0)
                        throw new InvalidDataException("编译产物无效，请重新编译。");
                    payload|=file.Name=="firmware.hex"||file.Name=="firmware.bin";
                    using(var stream=file.OpenRead())
                        manifest.Append(file.Name).Append(" ").AppendLine(BitConverter.ToString(sha.ComputeHash(stream)));
                }
            }
            if(!payload)throw new InvalidDataException("未找到烧录产物。");
            return Hash(Utf8.GetBytes(manifest.ToString()));
        }
        static void Forget(Output job) {
            if(job==null)return;
            try{
                var dir=new DirectoryInfo(job.Path);
                if(dir.Exists && String.Equals(dir.Parent.FullName,Base,StringComparison.OrdinalIgnoreCase) &&
                   Regex.IsMatch(dir.Name,"^[0-9a-f]{32}\\z") && (dir.Attributes&FileAttributes.ReparsePoint)==0)
                    dir.Delete(true);
            }catch(IOException){}catch(UnauthorizedAccessException){}
        }
        static List<Port> Devices() {
            var result=new List<Port>();
            var names=new HashSet<string>(SerialPort.GetPortNames().Where(s=>Com.IsMatch(s)),StringComparer.OrdinalIgnoreCase);
            var probes=new Dictionary<string,string>();
            try {
                using(var q=new ManagementObjectSearcher("SELECT Name,PNPDeviceID FROM Win32_PnPEntity WHERE ConfigManagerErrorCode=0 AND (Name LIKE '%(COM%' OR PNPDeviceID LIKE 'USB%VID_0483%')"))
                using(var found=q.Get()){
                    foreach(ManagementObject d in found){
                        string title=Convert.ToString(d["Name"]),key=Convert.ToString(d["PNPDeviceID"]);
                        var m=Regex.Match(title,@"\((COM[1-9][0-9]{0,3})\)$");
                        if(m.Success && key.Length>0 && names.Remove(m.Groups[1].Value)){
                            result.Add(new Port{name=m.Groups[1].Value,title=title,identity=Hash(Utf8.GetBytes(key))});
                        }
                        // Count the USB parent only. Composite interfaces are not additional probes.
                        if(Regex.IsMatch(key,@"^USB\\VID_0483&PID_(3748|374B|374D|374E|374F|3752|3753|3754)\\",RegexOptions.IgnoreCase))
                            probes[key]=title;
                    }
                }
            }catch(ManagementException){}catch(UnauthorizedAccessException){}
            if(probes.Count==1){
                result.Add(new Port{name="STLINK",title="ST-LINK · SWD",identity=Hash(Utf8.GetBytes(probes.Keys.First()))});
            }
            // Serial monitor is still possible without a stable PnP identity. Never flash such a port.
            foreach(var name in names)result.Add(new Port{name=name,title=name+" · 未验证设备标识",identity=""});
            return result.OrderBy(p=>p.name).ToList();
        }
        void StopBuild() {
            lock(gate) {
                if(Uploading)return;
                cancelled=true;
                if(processGroup!=IntPtr.Zero)TerminateJobObject(processGroup,1);
            }
        }
        Status Execute(Request req,Output job,string arguments) {
            if(!File.Exists(Worker))throw new InvalidDataException("未安装 Rust 编译助手，请修复迹光安装。");
            var info=new ProcessStartInfo(Worker,arguments){
                WorkingDirectory=job==null?AppDomain.CurrentDomain.BaseDirectory:job.Path,
                UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,
                RedirectStandardOutput=true,RedirectStandardError=true,StandardOutputEncoding=Utf8,StandardErrorEncoding=Utf8
            };
            var log=new StringBuilder();
            var clock=Stopwatch.StartNew();
            using(var proc=new Process{StartInfo=info}){
                DataReceivedEventHandler line=delegate(object sender,DataReceivedEventArgs args){
                    if(String.IsNullOrEmpty(args.Data))return;
                    lock(log){
                        var text=args.Data.Length>2000?args.Data.Substring(0,2000):args.Data;
                        log.AppendLine(text);
                        if(log.Length>49152)log.Remove(0,log.Length-40000);
                        if(clock.ElapsedMilliseconds<300||disposed||owner.IsDisposed)return;
                        clock.Restart();
                        var tail=log.ToString(Math.Max(0,log.Length-1600),Math.Min(log.Length,1600));
                        try{owner.BeginInvoke((Action)delegate{
                            if(!disposed)send(new {kit40=req.id,progress=tail});
                        });}catch(InvalidOperationException){}
                    }
                };
                proc.OutputDataReceived+=line;
                proc.ErrorDataReceived+=line;
                lock(gate){
                    if(cancelled||disposed)return new Status{Log="已取消编译。"};
                    proc.Start();
                    if(!Uploading){
                        processGroup=CreateJobObject(IntPtr.Zero,null);
                        if(processGroup==IntPtr.Zero||!AssignProcessToJobObject(processGroup,proc.Handle)){
                            if(processGroup!=IntPtr.Zero)CloseHandle(processGroup);
                            processGroup=IntPtr.Zero;
                            if(!proc.HasExited){proc.StandardInput.Close();throw new InvalidDataException("无法启动受管理的编译进程。");}
                        }
                    }
                }
                try{
                    proc.BeginOutputReadLine();proc.BeginErrorReadLine();
                    using(Stream input=proc.StandardInput.BaseStream) {
                        var bytes=Utf8.GetBytes(req.code??"");
                        if(bytes.Length>0)input.Write(bytes,0,bytes.Length);
                    }
                    if(req.op=="status"&&!proc.WaitForExit(15000))StopBuild();
                    proc.WaitForExit();
                    return new Status{Ok=!cancelled&&proc.ExitCode==0,Log=cancelled?"已取消或工具响应超时。":log.ToString()};
                }finally{lock(gate){if(processGroup!=IntPtr.Zero)CloseHandle(processGroup);processGroup=IntPtr.Zero;}}
            }
        }
        void Disconnect(){
            if(monitor==null)return;
            try{monitor.Dispose();}catch(IOException){}finally{monitor=null;}
        }
        void OpenPage(string op){
            if(testing)return;
            var link=op=="site"?"https://chenlaoshiyf.github.io/TraceGarden/":
                     op=="update"?"https://chenlaoshiyf.github.io/TraceGarden/#download":
                     op=="platformio"?"https://docs.platformio.org/en/latest/core/installation/index.html":
                     "https://github.com/ChenLaoshiYF/TraceGarden";
            Process.Start(new ProcessStartInfo(link){UseShellExecute=true});
        }
        void CheckSource(Request req) {
            if(!targets.ContainsKey(req.board??"")||String.IsNullOrWhiteSpace(req.code)||req.code.IndexOf('\0')>=0||
               Utf8.GetByteCount(req.code)>512*1024)throw new InvalidDataException("请核对板型与代码，单个草图限 512 KiB。");
        }
        Output CheckProof(Request req){
            CheckSource(req);
            var job=last;
            if(job==null||job.Board!=req.board||job.Proof!=req.proof||job.Source!=Hash(Utf8.GetBytes(req.code)))
                throw new InvalidDataException("未编译或代码、型号已变化，请重新编译。");
            return job;
        }
        async Task<object> Action(Request req) {
            switch(req.op){
                case "site":case "update":case "repo":case "platformio":
                    OpenPage(req.op);return new {ok=true};
                case "ports":
                    return new {ports=await Task.Run(()=>Devices())};
                case "status":{
                    var r=await Task.Run(()=>Execute(req,null,"status"));
                    return new {ok=r.Ok,log=r.Log};
                }
                case "compile":{
                    CheckSource(req);
                    var prev=last;last=null;
                    var job=new Output {Board=req.board,Source=Hash(Utf8.GetBytes(req.code)),Path=Path.Combine(Base,Guid.NewGuid().ToString("N"))};
                    bool keep=false;
                    try{
                        var r=await Task.Run(delegate{
                            Forget(prev);Directory.CreateDirectory(job.Path);
                            var run=Execute(req,job,"compile "+job.Board);
                            if(run.Ok)job.Proof=Signature(job);
                            return run;
                        });
                        if(r.Ok&&!disposed&&!cancelled){last=job;keep=true;}
                        return new {ok=keep,log=r.Log,proof=keep?job.Proof:null};
                    }finally{if(!keep)Forget(job);}
                }
                case "binary":{
                    var job=CheckProof(req);
                    return await Task.Run<object>(delegate{
                        if(job.Proof!=Signature(job))throw new InvalidDataException("产物已变化，请重新编译。");
                        var dir=new DirectoryInfo(Path.Combine(job.Path,".pio","build","tracegarden"));
                        var files=dir.GetFiles().Where(f=>new[]{".hex",".bin"}.Contains(f.Extension)).ToList();
                        if(files.Sum(f=>f.Length)>8*1024*1024)throw new InvalidDataException("固件大于 8 MiB，请改用导出工程。");
                        return new {files=files.Select(f=>new {name=f.Name,bytes=Convert.ToBase64String(File.ReadAllBytes(f.FullName))}).ToList()};
                    });
                }
                case "upload":{
                    if(testing)throw new InvalidDataException("测试会话禁用烧录。");
                    var job=CheckProof(req);
                    var target=targets[req.board];
                    bool st=target[2]=="stlink";
                    if((st?req.port!="STLINK":!Com.IsMatch(req.port??""))||String.IsNullOrEmpty(req.identity))
                        throw new InvalidDataException("未选择可验证的端口。");
                    if(monitor!=null)throw new InvalidDataException("请先关闭串口监视器。");
                    var valid=(Func<bool>)(()=>Devices().Any(p=>p.identity==req.identity && p.name==req.port)&&Signature(job)==job.Proof);
                    if(!await Task.Run(valid))throw new InvalidDataException("设备或固件发生变化。请刷新端口并重新核对。");
                    if(disposed||owner.IsDisposed)return new {ok=false};
                    var text=target[4]+"\r\n目标芯片  "+target[3]+"\r\n连接  "+req.port+" / "+target[2]+
                        "\r\n产物指纹  "+job.Proof.Substring(0,16)+"\r\n\r\n请核实实物型号和目标接线。此操作会覆盖原有固件，不能撤销。确认写入？";
                    if(MessageBox.Show(owner,text,"迹光 · 确认写入硬件",MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)
                        return new {ok=false,cancelled=true,log="已取消，未写入设备。"};
                    Uploading=true;
                    try{
                        if(!await Task.Run(valid))throw new InvalidDataException("确认后设备或文件已变更，已阻止写入。");
                        var r=await Task.Run(()=>Execute(req,job,"upload "+job.Board+" "+req.port+" --confirmed-replace"));
                        return new {ok=r.Ok,log=r.Log};
                    }finally{Uploading=false;}
                }
                case "serial-open":{
                    if(testing||!Com.IsMatch(req.port??"")||!new[]{9600,19200,38400,57600,115200,230400,460800,921600}.Contains(req.baud))
                        throw new InvalidDataException("请选择串口与波特率。");
                    Disconnect();
                    var open=await Task.Run(delegate{
                        if(!Devices().Any(p=>p.name==req.port&&p.identity==req.identity))throw new InvalidDataException("端口已变化。");
                        var device=new SerialPort(req.port,req.baud,Parity.None,8,StopBits.One){
                            Encoding=Utf8,ReadTimeout=250,WriteTimeout=250,DtrEnable=false,RtsEnable=false
                        };
                        try{device.Open();return device;}catch{device.Dispose();throw;}
                    });
                    if(disposed){open.Dispose();return new {ok=false};}
                    monitor=open;return new {ok=true};
                }
                case "serial-read":{
                    if(monitor==null||!monitor.IsOpen)throw new InvalidDataException("串口已断开，请重新连接。");
                    var text=monitor.ReadExisting();
                    return new {text=text.Length>16384?text.Substring(text.Length-16384):text};
                }
            }
            throw new InvalidDataException("未知操作。");
        }
        public async void Receive(string data) {
            Request req=null;
            bool entered=false;
            try{
                if(data.Length>3500000||disposed)return;
                req=serializer.Deserialize<Request>(data);
                if(req==null||req.id<=0)return;
                object result;
                if(req.op=="cancel"){
                    if(Uploading)throw new InvalidDataException("正在写入设备，请勿断开。");
                    StopBuild();result=new {ok=true};
                }else if(req.op=="serial-close"){Disconnect();result=new {ok=true};}
                else if(req.op=="ports"||req.op=="site"||req.op=="update"||req.op=="repo"||req.op=="platformio"){
                    // An old dialog can still be enumerating devices while a new one opens.
                    // These read-only operations do not own a build or a serial connection.
                    result=await Action(req);
                }else{
                    if(busy)throw new InvalidDataException("工具正在工作，请稍候。");
                    lock(gate){busy=true;entered=true;cancelled=false;}
                    result=await Action(req);
                }
                if(!disposed)send(new {kit40=req.id,result=result});
            }catch(Exception e){
                if(req!=null&&req.op=="serial-read")Disconnect();
                string message=e is InvalidDataException?e.Message:
                    e is UnauthorizedAccessException?"访问失败，请检查设备占用或目录权限。":
                    e is IOException?"读写失败，请检查设备连接与项目目录。":
                    "本机工具不可用，请核对 PlatformIO、系统驱动或默认浏览器。";
                if(req!=null&&!disposed)send(new {kit40=req.id,error=message});
            }finally{if(entered)busy=false;}
        }
        public void Dispose(){
            disposed=true;StopBuild();Disconnect();
            if(!Uploading)Forget(last);
        }
    }
}
