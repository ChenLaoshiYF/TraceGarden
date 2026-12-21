// Run with Cast.cs as a separate console executable. No LAN or firewall changes.
using System;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;
namespace TraceGarden {
    static class CastTest {
        static void Check(bool ok) { if (!ok) throw new Exception("Cast test failed"); }
        static byte[] Read(string url,string method,int expected) {
            var req=(HttpWebRequest)WebRequest.Create(url);
            req.Timeout=2000; req.Proxy=null; req.Method=method;
            HttpWebResponse resp;
            try {resp=(HttpWebResponse)req.GetResponse();}
            catch(WebException e) {resp=e.Response as HttpWebResponse; if (resp==null) throw;}
            using (resp) using (var buf=new MemoryStream()) {
                Check((int)resp.StatusCode==expected && resp.Headers["Cache-Control"]=="no-store");
                resp.GetResponseStream().CopyTo(buf);
                return buf.ToArray();
            }
        }
        static void Closed(string url) {
            try {Read(url,"GET",200);}
            catch(WebException) {return;}
            throw new Exception("Expected listener to stop.");
        }
        public static void Main(string[] args) {
            Check(Cast.Private(IPAddress.Parse("172.16.0.1")) && !Cast.Private(IPAddress.Parse("172.32.0.1")));
            Check(!Cast.Private(IPAddress.Any) && !Cast.Private(IPAddress.IPv6Any));
            byte[] a=File.ReadAllBytes(args[0]),b=File.ReadAllBytes(args[1]);
            string url;
            using(var cast=new Cast("127.0.0.1",a,30)) {
                url=cast.Url;
                Check(Encoding.UTF8.GetString(Read(url,"GET",200)).Contains("board.png"));
                Check(Convert.ToBase64String(Read(url+"board.png","GET",200))==Convert.ToBase64String(a));
                Check(Read(new Uri(url).GetLeftPart(UriPartial.Authority)+"/","GET",404).Length==0);
                Check(Read(url+"project.tgarden","GET",404).Length==0);
                Check(Read(url+"board.png","POST",404).Length==0);
                cast.SetFrame(b);
                Check(Convert.ToBase64String(Read(url+"board.png","GET",200))==Convert.ToBase64String(b));
            }
            Closed(url);
            using(var cast=new Cast("127.0.0.1",a,1)) {
                Check(cast.Url!=url);Thread.Sleep(1350);Check(!cast.Active);Closed(cast.Url);
            }
            Console.WriteLine("Loopback cast: PNG round-trip, refresh, private scope, missing URL, method, stop and expiry passed");
        }
    }
}
