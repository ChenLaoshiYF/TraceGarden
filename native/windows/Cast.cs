using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

namespace TraceGarden {
    // Serve just one approved, in-memory PNG. There is no filesystem or RPC endpoint.
    sealed class Cast : IDisposable {
        readonly TcpListener listener;
        readonly string path;
        readonly Timer expiry;
        readonly object gate = new object();
        readonly HashSet<TcpClient> clients = new HashSet<TcpClient>();
        byte[] frame;
        public readonly string Url;
        public readonly DateTime Until;
        public bool Active { get { lock(gate) return frame!=null && DateTime.UtcNow<Until; } }

        public static bool Private(IPAddress address) {
            byte[] b=address.GetAddressBytes();
            return b.Length==4 && (b[0]==10 || (b[0]==172 && b[1]>=16 && b[1]<=31) ||
                (b[0]==192 && b[1]==168) || address.Equals(IPAddress.Loopback));
        }
        public static List<string> Addresses() {
            var names=new List<string>{"127.0.0.1"};
            foreach (var net in NetworkInterface.GetAllNetworkInterfaces()) {
                if (net.OperationalStatus!=OperationalStatus.Up ||
                   (net.NetworkInterfaceType!=NetworkInterfaceType.Ethernet &&
                    net.NetworkInterfaceType!=NetworkInterfaceType.Wireless80211)) continue;
                foreach (var a in net.GetIPProperties().UnicastAddresses) {
                    string name=a.Address.ToString();
                    if (Private(a.Address) && !names.Contains(name)) names.Add(name);
                }
            }
            return names;
        }

        public Cast(string host,byte[] data,int seconds) {
            if (!Addresses().Contains(host) || seconds<1 || seconds>600)
                throw new InvalidDataException("请选择本机或可用的内网地址。");
            SetFrame(data);
            var nonce=new byte[24];
            using (var rng=RandomNumberGenerator.Create()) rng.GetBytes(nonce);
            path="/"+BitConverter.ToString(nonce).Replace("-","").ToLowerInvariant()+"/";
            listener=new TcpListener(IPAddress.Parse(host),0);
            listener.ExclusiveAddressUse=true;
            listener.Start(8);
            Url="http://"+listener.LocalEndpoint+path;
            Until=DateTime.UtcNow.AddSeconds(seconds);
            expiry=new Timer(_=>Dispose(),null,seconds*1000,Timeout.Infinite);
            new Thread(Listen){IsBackground=true}.Start();
        }
        public void SetFrame(byte[] png) {
            if (png==null || png.Length<32 || png.Length>8*1024*1024 ||
                BitConverter.ToString(png,0,8)!="89-50-4E-47-0D-0A-1A-0A")
                throw new InvalidDataException("只接收 8 MiB 以内的 PNG 图纸。");
            lock(gate) {
                if (listener!=null && !Active) throw new InvalidDataException("投屏已结束。");
                frame=png;
            }
        }
        void Listen() {
            try {
                while (Active) {
                    var c=listener.AcceptTcpClient();
                    lock(gate) {
                        if (!Active || clients.Count>=8 || !Private(((IPEndPoint)c.Client.RemoteEndPoint).Address)) {
                            c.Close(); continue;
                        }
                        clients.Add(c);
                    }
                    ThreadPool.QueueUserWorkItem(Serve,c);
                }
            } catch (SocketException) {} catch (ObjectDisposedException) {} catch (InvalidOperationException) {}
            finally { Dispose(); }
        }
        void Serve(object item) {
            var c=(TcpClient)item;
            try {
                c.ReceiveTimeout=2000; c.SendTimeout=4000;
                using (var io=c.GetStream()) {
                    var buf=new byte[8192]; int used=0;
                    DateTime limit=DateTime.UtcNow.AddSeconds(3);
                    string raw="";
                    while (Active && DateTime.UtcNow<limit && used<buf.Length) {
                        int n=io.Read(buf,used,buf.Length-used);
                        if (n==0) return;
                        used+=n;raw=Encoding.ASCII.GetString(buf,0,used);
                        if (raw.Contains("\r\n\r\n")) break;
                    }
                    if (!Active || !raw.Contains("\r\n\r\n")) return;
                    string[] first=raw.Substring(0,raw.IndexOf("\r\n",StringComparison.Ordinal)).Split(' ');
                    string target=first.Length==3 && first[0]=="GET" && (first[2]=="HTTP/1.1" || first[2]=="HTTP/1.0") ? first[1] : "";
                    byte[] data;
                    string type,status;
                    lock(gate) {
                        if (!Active) return;
                        if (target==path+"board.png") {
                            data=frame;type="image/png";status="200 OK";
                        } else if (target==path) {
                            data=Encoding.UTF8.GetBytes("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width, initial-scale=1'><meta http-equiv=refresh content='6'><title>TraceGarden · 只读</title><style>body{background:#171d24;margin:0}img{width:100%;height:100vh;object-fit:contain}</style><img alt='TraceGarden' src='board.png'>");
                            type="text/html; charset=utf-8";status="200 OK";
                        } else {
                            data=new byte[0];type="text/plain";status="404 Not Found";
                        }
                    }
                    var head=Encoding.ASCII.GetBytes("HTTP/1.1 "+status+"\r\nContent-Type: "+type+
                        "\r\nContent-Length: "+data.Length+"\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\n"+
                        "Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; frame-ancestors 'none'\r\n"+
                        "X-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n");
                    io.Write(head,0,head.Length);
                    io.Write(data,0,data.Length);
                }
            } catch(IOException) {} catch(SocketException) {} catch(ObjectDisposedException) {} catch(InvalidOperationException) {}
            finally {lock(gate)clients.Remove(c);c.Close();}
        }
        public void Dispose() {
            lock(gate) {
                if (frame==null) return;
                frame=null;expiry.Dispose();listener.Stop();
                foreach (var client in clients) client.Close();
                clients.Clear();
            }
        }
    }
}
