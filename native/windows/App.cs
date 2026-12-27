using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyProduct("TraceGarden EDA")]
[assembly: AssemblyTitle("TraceGarden EDA")]
[assembly: AssemblyVersion("0.40.2.0")]
[assembly: AssemblyFileVersion("0.40.2.0")]

namespace TraceGarden {
    static class Program {
        [STAThread]
        public static int Main(string[] args) {
            bool verify = args.Length==1 && (args[0]=="--self-test"||args[0]=="--check-compiler");
            string testFolder=null;
            if (verify) {
                testFolder = Path.Combine(Path.GetTempPath(),"TraceGarden-Test-"+Guid.NewGuid().ToString("N"));
                Directory.CreateDirectory(testFolder);
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            try {
                string startup = !verify && args.Length==1 && !args[0].StartsWith("-") ? args[0] : null;
                using (var form=new Editor(testFolder,startup)) {
                    Application.Run(form);
                    return form.Result;
                }
            } catch (Exception e) {
                if (verify) TraceTest(e.ToString());
                else MessageBox.Show("无法启动本地编辑器。\r\n"+e.Message,"TraceGarden",MessageBoxButtons.OK,MessageBoxIcon.Error);
                return 1;
            }
        }
        public static void TraceTest(string text) {
            string name="TraceGarden-Test-"+Process.GetCurrentProcess().Id+".log";
            File.AppendAllText(Path.Combine(Path.GetTempPath(),name),text+Environment.NewLine,Encoding.UTF8);
        }
    }

    sealed partial class Editor : Form {
        const string Origin="https://tracegarden.invalid/editor";
        readonly WebView2 view=new WebView2();
        readonly string testFolder;
        readonly NativeFiles files;
        readonly Firmware40 kit;
        readonly JavaScriptSerializer json = new JavaScriptSerializer();
        readonly Timer watchdog = new Timer {Interval=45000};
        readonly bool compilerTest=Array.IndexOf(Environment.GetCommandLineArgs(),"--check-compiler")>0;
        bool ready,receiving;
        public int Result {get;private set;}

        public Editor(string testFolder,string startup) {
            this.testFolder=testFolder;
            files=new NativeFiles(this,testFolder,startup);
            json.MaxJsonLength=16*1024*1024;
            kit=new Firmware40(this,testFolder!=null,delegate(object packet){
                if(!IsDisposed && ready && view.CoreWebView2!=null && view.CoreWebView2.Source==Origin)
                    view.CoreWebView2.PostWebMessageAsJson(json.Serialize(packet));
            });
            Text="TraceGarden EDA";
            Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            StartPosition=FormStartPosition.CenterScreen;
            MinimumSize=new Size(960,640);
            Size=new Size(1440,960);
            BackColor=Color.FromArgb(31,38,44);
            view.Dock=DockStyle.Fill;
            view.DefaultBackgroundColor=BackColor;
            Controls.Add(view);
            Menu=new MainMenu(new[] {
                Group("文件(&F)",ActionItem("新建工程","blank"),ActionItem("打开或导入…  Ctrl+O","open"),
                    ActionItem("另存工程…  Ctrl+S","save"),ActionItem("导出…","export"),
                    ActionItem("文件迁移与预检","transfer"),ActionItem("重命名","rename"),ActionItem("示例工程","examples"),
                    new MenuItem("-"),new MenuItem("退出  Alt+F4",delegate {Close();})),
                Group("编辑(&E)",ActionItem("撤销  Ctrl+Z","undo"),ActionItem("重做  Ctrl+Y","redo"),
                    ActionItem("复制元件  Ctrl+D","copy"),ActionItem("旋转  R","rotate"),
                    ActionItem("删除  Del","trash"),ActionItem("新建元件","newpart")),
                Group("视图(&V)",ViewItem("面包板","bb"),ViewItem("原理图","sch"),
                    ViewItem("PCB","pcb"),ViewItem("程序","code"),new MenuItem("-"),
                    ActionItem("适合画布  0","fit"),ActionItem("放大","inZoom"),ActionItem("缩小","outZoom"),
                    ActionItem("网格","mesh"),ActionItem("自动整理当前布局","arrange"),ActionItem("只读投屏…","cast13")),
                Group("分析(&A)",ActionItem("电路检查","check"),ActionItem("开始或停止直流仿真","run"),
                    ActionItem("信号分析","signals"),ActionItem("交叉探查","linked"),ActionItem("工程分析","desk"),ActionItem("参数扫描","sweep"),ActionItem("物料清单","bom")),
                Group("装配(&M)",ActionItem("外壳与安装孔","mechanical"),ActionItem("STEP 外壳","step13"),
                    ActionItem("装配朗读与溯源","assembly"),ActionItem("扫码查位号","scan13"),ActionItem("拍照核对方向","orient13"),ActionItem("返修对照","repair13")),
                Group("开发(&D)",ActionItem("单片机与开发板","mcu14"),ViewItem("编辑代码","code"),
                    ActionItem("编译与烧录…","firmware40"), ActionItem("串口监视器…","serial40")),
                Group("帮助(&H)",ActionItem("设置…  Ctrl+,","settings40"),ActionItem("操作指南","help"),
                    new MenuItem("关于 TraceGarden",delegate {
                        MessageBox.Show(this,"TraceGarden EDA "+Application.ProductVersion+"  /  Windows x64\r\nRust · WebAssembly · WebView2\r\n\r\n开发者  小陈同学 · 小余同学\r\n本地工程编辑与分析。投屏仅在手动开启时运行。制板前请核实封装、钻孔与工艺。","TraceGarden");
                    }))
            });
            if (testFolder==null) WindowState=FormWindowState.Maximized;
            else {
                ShowInTaskbar=false;
                Opacity=0;
                Result=1;
                if(compilerTest)watchdog.Interval=300000;
                watchdog.Tick+=delegate {Fail("自检超时。");};
                watchdog.Start();
            }
            Shown+=async delegate {await Start();};
            FormClosing+=delegate(object sender,FormClosingEventArgs e){
                if(kit.Uploading){e.Cancel=true;MessageBox.Show(this,"正在写入固件，请勿断开设备。","迹光");}
            };
            FormClosed+=delegate {kit.Dispose();watchdog.Stop();files.EndVoice();files.StopCast();files.Clear();};
        }

        MenuItem Group(string name,params MenuItem[] children) {return new MenuItem(name,children);}
        MenuItem ViewItem(string text,string name) {
            return new MenuItem(text,delegate {SendMenu("changeView",name);});
        }
        MenuItem ActionItem(string text,string name) {
            return new MenuItem(text,delegate {SendMenu("runAction",name);});
        }
        async void SendMenu(string entry,string name) {
            if (!ready || receiving || view.CoreWebView2.Source!=Origin) return;
            try {
                await view.CoreWebView2.ExecuteScriptAsync("if (!document.querySelector('dialog[open]')) window."+
                    entry+"("+json.Serialize(name)+");");
            } catch (Exception ex) {
                if (!IsDisposed) MessageBox.Show(this,ex.Message,"TraceGarden");
            }
        }
        static Stream Resource(string key) {
            var data=Assembly.GetExecutingAssembly().GetManifestResourceStream(key);
            if(data==null) throw new FileNotFoundException(key);
            return data;
        }
        static string TextResource(string key) {
            using (var reader=new StreamReader(Resource(key),Encoding.UTF8)) return reader.ReadToEnd();
        }
        async Task Start() {
            try {
                string state=testFolder??Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"TraceGarden");
                var options=new CoreWebView2EnvironmentOptions("--disable-background-networking --disable-sync");
                var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(state,"WebView2"),options);
                if (IsDisposed) return;
                await view.EnsureCoreWebView2Async(env);
                if (IsDisposed) return;
                var core=view.CoreWebView2;
                var s=core.Settings;
                s.AreHostObjectsAllowed=false;
                s.AreDevToolsEnabled=false;
                s.AreDefaultContextMenusEnabled=false;
                s.AreBrowserAcceleratorKeysEnabled=false;
                s.IsStatusBarEnabled=false;
                s.IsZoomControlEnabled=false;
                s.IsWebMessageEnabled=true;
                s.IsPasswordAutosaveEnabled=false;
                s.IsGeneralAutofillEnabled=false;
                core.NavigationStarting+=(sender,e)=>{
                    if (e.Uri!=Origin) {e.Cancel=true;return;}
                    files.EndVoice();files.StopCast();ready=false;
                };
                core.FrameNavigationStarting+=(sender,e)=>e.Cancel=true;
                core.NewWindowRequested+=(sender,e)=>e.Handled=true;
                core.LaunchingExternalUriScheme+=(sender,e)=>e.Cancel=true;
                core.PermissionRequested+=(sender,e)=>{
                    e.State=e.PermissionKind==CoreWebView2PermissionKind.Camera && testFolder==null &&
                        e.IsUserInitiated && core.Source==Origin && e.Uri.StartsWith("https://tracegarden.invalid/",StringComparison.Ordinal)
                        ?CoreWebView2PermissionState.Default:CoreWebView2PermissionState.Deny;
                };
                core.DownloadStarting+=(sender,e)=>e.Cancel=true;
                core.WebMessageReceived+=Receive;
                core.DocumentTitleChanged+=delegate {
                    if (!IsDisposed && core.Source==Origin)
                        Text=core.DocumentTitle.Replace("\r"," ").Replace("\n"," ")+"  —  Windows";
                };
                core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
                core.WebResourceRequested+=(sender,e)=>{
                    if (e.Request.Uri==Origin && e.Request.Method=="GET" &&
                        e.ResourceContext==CoreWebView2WebResourceContext.Document) {
                        e.Response=env.CreateWebResourceResponse(Resource("Editor.html"),200,"OK",
                            "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
                    } else if (!e.Request.Uri.StartsWith("blob:https://tracegarden.invalid/",StringComparison.Ordinal) &&
                               !e.Request.Uri.StartsWith("data:",StringComparison.Ordinal)) {
                        e.Response=env.CreateWebResourceResponse(null,403,"Forbidden","Cache-Control: no-store");
                    }
                };
                await core.AddScriptToExecuteOnDocumentCreatedAsync(TextResource("Native.js"));
                core.NavigationCompleted+=async(sender,e)=>{
                    if(ready && !e.IsSuccess)return; // a link blocked by NavigationStarting
                    if(!e.IsSuccess || core.Source!=Origin) {Fail("内置编辑器加载失败。"+e.WebErrorStatus);return;}
                    if(!ready&&testFolder==null&&Environment.GetEnvironmentVariable("TRACEGARDEN_DISABLE_MCP")!="1")Listen();
                    ready=true;
                    if (testFolder!=null) await Verify();
                    else if (files.HasStartupFile) SendMenu("runAction","open");
                };
                core.Navigate(Origin);
            } catch(WebView2RuntimeNotFoundException) {
                Fail("请先安装 Microsoft Edge WebView2 Runtime x64，然后重新打开 TraceGarden。");
            } catch(Exception e) {Fail(e.ToString());}
        }

        void Receive(object sender,CoreWebView2WebMessageReceivedEventArgs e) {
            if (!ready || e.Source!=Origin || view.CoreWebView2.Source!=Origin) return;
            string msg;
            try {msg=e.TryGetWebMessageAsString();} catch {return;}
            if(msg.StartsWith("kit40:",StringComparison.Ordinal)){
                BeginInvoke((Action)delegate{
                    if(ready&&!IsDisposed&&view.CoreWebView2.Source==Origin)kit.Receive(msg.Substring(6));
                });
                return;
            }
            if(receiving)return;
            if(msg=="stopVoice"){files.EndVoice();return;}
            receiving=true;
            // Avoid entering a nested modal loop inside a WebView2 callback.
            BeginInvoke((Action)delegate {
                try {
                    if (!ready || IsDisposed || view.CoreWebView2.Source!=Origin) return;
                    object response;
                    try {response=files.Dispatch(msg);}
                    catch (Exception error) {
                        files.Clear();
                        response=new {error=error is InvalidDataException?error.Message:"文件操作失败，请检查权限、路径或磁盘空间。"};
                    }
                    if (!IsDisposed && view.CoreWebView2.Source==Origin)
                        view.CoreWebView2.PostWebMessageAsJson(json.Serialize(response));
                } finally {receiving=false;}
            });
        }
        void Fail(string reason) {
            if(IsDisposed)return;
            Result=1;
            if(testFolder!=null) Program.TraceTest("FAIL "+reason);
            else MessageBox.Show(this,reason,"TraceGarden",MessageBoxButtons.OK,MessageBoxIcon.Error);
            Close();
        }
        async Task Verify() {
            try {
                var core=view.CoreWebView2;
                Program.TraceTest("WebView2 "+core.Environment.BrowserVersionString);
                var result=await core.ExecuteScriptAsync(TextResource(compilerTest?"FirmwareCheck40.js":"Smoke.js"));
                if (result!="true") throw new Exception("Editor or native bridge unavailable. Result "+result);
                for(int i=0;i<(compilerTest?2100:120) && !IsDisposed;++i) {
                    await Task.Delay(120);
                    string status=await core.ExecuteScriptAsync("window.tgSmokeResult || ''");
                    if(status=="\"\"") continue;
                    Program.TraceTest(status);
                    if(status!="\"PASS\"") throw new Exception("Editor smoke check failed.");
                    if(compilerTest){
                        Program.TraceTest(await core.ExecuteScriptAsync("window.tgReport"));
                        Result=0;Close();return;
                    }
                    if (!File.Exists(Path.Combine(testFolder,"check.png"))) throw new Exception("Native file write missing.");
                    var prefix=Path.Combine(Path.GetTempPath(),"TraceGarden-Test-"+Process.GetCurrentProcess().Id);
                    foreach (var ext in new[]{".tgarden",".zip",".json",".dxf"})
                        File.Copy(Path.Combine(testFolder,"check"+ext),prefix+ext,true);
                    File.Copy(Path.Combine(testFolder,"check.png"),prefix+".png",true);
                    if(File.Exists(Path.Combine(testFolder,"check.wav")))
                        File.Copy(Path.Combine(testFolder,"check.wav"),prefix+".wav",true);
                    Program.TraceTest(await core.ExecuteScriptAsync("window.tgReport"));
                    Result=0;
                    Close();
                    return;
                }
                Fail("Editor check timed out.");
            } catch(Exception e) {Fail(e.ToString());}
        }
    }
}
