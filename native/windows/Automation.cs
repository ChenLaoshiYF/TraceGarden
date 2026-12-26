using System;
using System.IO;
using System.IO.Pipes;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Threading.Tasks;
using System.Diagnostics;
using System.Web.Script.Serialization;

// One instance per editor process. Pipe ACL excludes network logons, even for this user.
namespace TraceGarden {
 sealed partial class Editor {
    NamedPipeServerStream endpoint;
    bool liveClosed;
    async void Listen() {
        const int limit=16*1024*1024;
        var acl=new PipeSecurity();
        acl.SetAccessRuleProtection(true,false);
        acl.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.NetworkSid,null),PipeAccessRights.FullControl,AccessControlType.Deny));
        acl.AddAccessRule(new PipeAccessRule(WindowsIdentity.GetCurrent().User,PipeAccessRights.FullControl,AccessControlType.Allow));
        string name="TraceGarden32-"+Process.GetCurrentProcess().Id;
        var serializer=new JavaScriptSerializer {MaxJsonLength=limit*2};
        FormClosed+=(s,e)=>{liveClosed=true;if(endpoint!=null)endpoint.Dispose();};
        while(!liveClosed) {
            try {
                using(var pipe=new NamedPipeServerStream(name,PipeDirection.InOut,1,PipeTransmissionMode.Byte,PipeOptions.Asynchronous,65536,65536,acl)) {
                    endpoint=pipe;
                    await pipe.WaitForConnectionAsync();
                    using(var timer=new System.Threading.Timer(_=>pipe.Dispose(),null,30000,System.Threading.Timeout.Infinite)){
                        var h=await ReadExact(pipe,4);
                        int n=BitConverter.ToInt32(h,0);
                        if(n<2||n>limit)continue;
                        var input=Convert.ToBase64String(await ReadExact(pipe,n));
                        if(!ready||view.CoreWebView2.Source!=Origin)continue;
                        // Data crosses the WebView boundary as base64 only. No user code or paths.
                        // Reading from the client is still bounded to 30 seconds.
                        // Once dispatched, allow the worker to reach its own 90 s limit.
                        timer.Change(120000,System.Threading.Timeout.Infinite);
                        string token=Guid.NewGuid().ToString("N");
                        var core=view.CoreWebView2;
                        await core.ExecuteScriptAsync("Live32.submit('"+token+"','"+input+"')");
                        string answer=null;
                        var elapsed=Stopwatch.StartNew();
                        while(elapsed.ElapsedMilliseconds<110000&&!liveClosed){
                            string result=await core.ExecuteScriptAsync("Live32.take('"+token+"')");
                            if(result!=null&&result!="null"){answer=serializer.Deserialize<string>(result);break;}
                            await Task.Delay(20);
                        }
                        if(answer==null)answer="{\"error\":\"Editor timeout. Read state before retrying.\"}";
                        var output=Encoding.UTF8.GetBytes(answer+"\n");
                        await pipe.WriteAsync(output,0,output.Length);
                    }
                }
                continue;
            } catch(Exception) {if(liveClosed)return;}
            await Task.Delay(45);
        }
    }
    static async Task<byte[]> ReadExact(Stream stream,int count){
        byte[] buf=new byte[count];
        for(int pos=0;pos<count;){
            int n=await stream.ReadAsync(buf,pos,count-pos);
            if(n==0)throw new EndOfStreamException();
            pos+=n;
        }
        return buf;
    }
 }
}
