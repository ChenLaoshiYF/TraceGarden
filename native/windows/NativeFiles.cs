using System;
using System.IO;
using System.Windows.Forms;

namespace TraceGarden {
    sealed class NativeFiles {
        public const int Block = 192 * 1024;
        public const int ReadLimit = 16 * 1024 * 1024;
        public const int WriteLimit = 64 * 1024 * 1024;
        const string Inputs = ".tgarden .json .fz .fzz .fzp .fzpz .fzb .fzbz .ino " +
            ".ms10 .ms11 .ms12 .ms13 .ms14 .ms15 .ms16 .ms17 .ms18 .ms19 .kicad_pcb .kicad_sch .brd .sch .cir .sp .spice .net .asc .png .jpg .jpeg .webp .gbr .gtl .gbl .gko .gm1 .gts .gbs .gto .gbo .drl .dxf .zip .gtp .gbp";
        const string Outputs = ".tgarden .svg .csv .json .zip .fz .fzz .fzpz .ino .png .cir " +
            ".ms10 .ms11 .ms12 .ms13 .ms14 .ms15 .ms16 .ms17 .ms18 .ms19 .kicad_pcb .kicad_sch .net .brd .sch .sp .spice .asc .gbr .gtl .gbl .gko .gm1 .gts .gbs .gto .gbo .drl .dxf";
        const string Filters =
            "所有支持的文件|*.tgarden;*.json;*.fz;*.fzz;*.fzp;*.fzpz;*.fzb;*.fzbz;*.ino;*.ms10;*.ms11;*.ms12;*.ms13;*.ms14;*.ms15;*.ms16;*.ms17;*.ms18;*.ms19;*.kicad_pcb;*.kicad_sch;*.brd;*.sch;*.cir;*.sp;*.spice;*.net;*.asc;*.png;*.jpg;*.jpeg;*.webp;*.gbr;*.gtl;*.gbl;*.gko;*.gm1;*.gts;*.gbs;*.gto;*.gbo;*.drl;*.dxf;*.zip;*.gtp;*.gbp|" +
            "TraceGarden 工程|*.tgarden;*.json|Fritzing 工程及元件|*.fz;*.fzz;*.fzp;*.fzpz;*.fzb;*.fzbz|" +
            "NI Multisim|*.ms10;*.ms11;*.ms12;*.ms13;*.ms14;*.ms15;*.ms16;*.ms17;*.ms18;*.ms19|" +
            "KiCad / EAGLE|*.kicad_pcb;*.kicad_sch;*.brd;*.sch|电路与网表|*.cir;*.sp;*.spice;*.net;*.asc|" +
            "CAM|*.zip;*.gtp;*.gbp;*.gbr;*.gtl;*.gbl;*.gts;*.gbs;*.gko;*.drl;*.gto;*.gbo|DXF 板框|*.dxf|图像文件|*.png;*.jpg;*.jpeg;*.webp;*.svg|Arduino 程序|*.ino";
        readonly Form owner;
        readonly string smokeFolder;
        string startupFile;
        public bool HasStartupFile { get { return startupFile!=null; } }
        byte[] data;
        int offset;
        string outputName;

        public NativeFiles(Form owner, string smokeFolder, string startup) {
            this.owner = owner;
            this.smokeFolder = smokeFolder;
            if (!String.IsNullOrWhiteSpace(startup)) {
                string full=Path.GetFullPath(startup);
                if (full.StartsWith(@"\\") || full.IndexOf(':',2)>=0 || !Allowed(Path.GetFileName(full),Inputs))
                    throw new InvalidDataException("请打开本地磁盘上支持的工程文件。");
                startupFile=full;
            }
        }

        static bool Allowed(string filename, string suffixes) {
            return !String.IsNullOrWhiteSpace(filename) && filename.Length <= 240 &&
                filename == filename.Trim() && filename.IndexOfAny(Path.GetInvalidFileNameChars()) < 0 &&
                Path.GetFileNameWithoutExtension(filename).Length > 0 &&
                Array.IndexOf(suffixes.Split(' '), Path.GetExtension(filename).ToLowerInvariant()) >= 0;
        }
        public void Clear() { data=null; offset=0; outputName=null; }

        object Pick() {
            if (data != null) throw new InvalidDataException("传输未结束。");
            string path;
            if (smokeFolder != null) {
                path = Path.Combine(smokeFolder,"check.png");
            } else if (startupFile!=null) {
                path = startupFile;
                startupFile=null;
            } else {
                using (var dlg = new OpenFileDialog {Title="打开工程、元件或图像", Filter=Filters,
                    RestoreDirectory=true, Multiselect=false, CheckFileExists=true, AddExtension=false,
                    DereferenceLinks=false, ValidateNames=true}) {
                    if (dlg.ShowDialog(owner) != DialogResult.OK) return new {cancelled=true};
                    path = dlg.FileName;
                }
            }
            string name = Path.GetFileName(path);
            if (!Allowed(name, Inputs)) throw new InvalidDataException("不支持此文件格式。");
            using (var stream = new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read)) {
                if (stream.Length > ReadLimit) throw new InvalidDataException("文件超过 16 MiB。");
                data = new byte[(int)stream.Length];
                int p=0, count;
                while (p<data.Length && (count=stream.Read(data,p,data.Length-p))>0) p+=count;
                if (p!=data.Length) throw new InvalidDataException("文件读取不完整。");
            }
            return new {name=name,size=data.Length};
        }

        object Commit() {
            if (outputName==null || data==null || offset!=data.Length)
                throw new InvalidDataException("保存数据不完整。");
            string path;
            if (smokeFolder != null) {
                path=Path.Combine(smokeFolder,"check"+Path.GetExtension(outputName));
            } else {
                string ext=Path.GetExtension(outputName);
                using (var dlg = new SaveFileDialog {Title="保存本地文件", FileName=outputName, DefaultExt=ext.Substring(1),
                    Filter=ext.Substring(1).ToUpperInvariant()+" 文件|*"+ext, RestoreDirectory=true, AddExtension=true,
                    OverwritePrompt=true, CheckPathExists=true, DereferenceLinks=false, ValidateNames=true}) {
                    if (dlg.ShowDialog(owner)!=DialogResult.OK) {Clear();return new {cancelled=true};}
                    path=dlg.FileName;
                }
                if (!String.Equals(Path.GetExtension(path),ext,StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException("请保留原文件扩展名。");
            }
            AtomicWrite(path,data);
            Clear();
            return new {ok=true};
        }

        // A failed transfer or write must not truncate an existing project.
        internal static void AtomicWrite(string path,byte[] payload) {
            string tmp=Path.Combine(Path.GetDirectoryName(path),".tg-"+Guid.NewGuid().ToString("N")+".tmp");
            bool created=false;
            try {
                using (var f=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
                    created=true;
                    f.Write(payload,0,payload.Length);
                    f.Flush(true);
                }
                if (File.Exists(path)) {
                    if ((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)
                        throw new IOException("不能覆盖软链接，请选择新路径。");
                    File.Replace(tmp,path,null);
                }
                else File.Move(tmp,path);
                created=false;
            } finally {if(created && File.Exists(tmp)) File.Delete(tmp);}
        }

        public object Dispatch(string msg) {
            if (msg==null || msg.Length>Block*4/3+16) throw new InvalidDataException("消息超出限制。");
            if (msg=="clear") Clear();
            else if (msg=="open") return Pick();
            else if (msg=="read" && outputName==null && data!=null && offset<data.Length) {
                int length=Math.Min(Block,data.Length-offset);
                string encoded=Convert.ToBase64String(data,offset,length);
                offset+=length;
                return new {data=encoded};
            } else if (msg.StartsWith("write:",StringComparison.Ordinal) && data==null) {
                string[] fields=msg.Split(new[]{':'},3);
                int size;
                if (fields.Length!=3 || !Int32.TryParse(fields[1],out size) || size<0 ||
                    size>WriteLimit || !Allowed(fields[2],Outputs)) throw new InvalidDataException("无效文件名、类型或长度。");
                data=new byte[size];outputName=fields[2];
            } else if (msg.StartsWith("send:",StringComparison.Ordinal) && outputName!=null && data!=null) {
                byte[] block=Convert.FromBase64String(msg.Substring(5));
                if (block.Length==0 || block.Length!=Math.Min(Block,data.Length-offset))
                    throw new InvalidDataException("保存数据块长度错误。");
                Array.Copy(block,0,data,offset,block.Length);
                offset+=block.Length;
            } else if (msg=="commit") return Commit();
            else throw new InvalidDataException("文件传输请求无效。");
            return new {ok=true};
        }
    }
}
