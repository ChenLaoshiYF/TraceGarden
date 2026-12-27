import AppKit
import WebKit
import Foundation

// The editor is a bundle resource. Neither navigation nor file paths come from
// project data. Native open/save panels are the only access to external files.
@MainActor final class TraceApplication: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandlerWithReply {
    private var window: NSWindow!
    private var web: WKWebView!
    private let entry = Bundle.main.url(forResource: "editor", withExtension: "html")!
    private let maxBytes = 16 * 1024 * 1024
    private let chunk = 48 * 1024
    private let inputs = Set("tgarden dxf svg step stp zip gtp gbp json fz fzz fzp fzpz fzb fzbz ino ms10 ms11 ms12 ms13 ms14 ms15 ms16 ms17 ms18 ms19 kicad_pcb kicad_sch brd sch cir sp spice net asc pdf png jpg jpeg webp gbr gtl gbl gko gm1 gts gbs gto gbo drl".split(separator: " ").map(String.init))
    private let outputs = Set("tgarden dxf svg csv json zip fz fzz fzpz ino png cir ms10 ms11 ms12 ms13 ms14 ms15 ms16 ms17 ms18 ms19 kicad_pcb kicad_sch net brd sch sp spice asc gbr gtl gbl gko gm1 gts gbs gto gbo drl".split(separator: " ").map(String.init))
    private var data = Data()
    private var cursor = 0
    private var length = 0
    private var name: String?
    private var busy = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        let adapter = Bundle.main.url(forResource: "bridge", withExtension: "js")!
        guard let js = try? String(contentsOf: adapter, encoding: .utf8) else {
            let alert = NSAlert()
            alert.messageText = "缺少 TraceGarden 文件桥。请重新安装。"
            alert.runModal()
            NSApp.terminate(nil)
            return
        }
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "tracegarden")
        config.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.allowsBackForwardNavigationGestures = false
        let frame = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        let size = NSRect(x: 0, y: 0, width: min(1500, frame.width * 0.93), height: min(960, frame.height * 0.9))
        window = NSWindow(contentRect: size, styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false)
        window.minSize = NSSize(width: 780, height: 560)
        window.title = "TraceGarden"
        window.contentView = web
        window.center()
        window.setFrameAutosaveName("TraceGardenEditor")
        window.isReleasedWhenClosed = false
        installMenus()
        window.makeKeyAndOrderFront(nil)
        web.loadFileURL(entry, allowingReadAccessTo: entry.deletingLastPathComponent())
        if CommandLine.arguments.contains("--self-test") {
            print("Testing bundled editor")
            DispatchQueue.main.asyncAfter(deadline: .now() + 55) { [self] in
                print("Timed out. Loading:",web.isLoading,"progress:",web.estimatedProgress)
                exit(3)
            }
            return
        }
        NSApp.activate(ignoringOtherApps: true)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard CommandLine.arguments.contains("--self-test") else { return }
        let films = ["gbr","gtl","gbl","gko","gm1","gts","gbs","gto","gbo","drl"]
        guard films.allSatisfy({ valid("lab.\($0)", inputs) && valid("lab.\($0)", outputs) }),
              !valid("bad/part.gko", outputs), !valid("lab.exe", outputs) else {
            print("CAM file type check failed")
            NSApplication.shared.terminate(nil)
            return
        }
        print("CAM picker validation 10/10")
        print("Navigation complete. Checking RC response and FZZ import.")
        let test = """
        if (!await Engine.ready) throw Error('Rust kernel')
        if (Math.abs(Lesson36.solve({load:2000}).volts-2.5)>1e-6) throw Error('loaded divider')
        const testBoard = Profile36.make(project.board, Profile36.preset('slot',90,60))
        if (Contours36.dxf(Fixture.drawing(testBoard)).rings.length!==2) throw Error('slot DXF')
        const q = Signals.example()
        const a = Engine.analyze(q)
        const freq = 1 / (.002 * Math.PI)
        const wave = Signals.response(q,a.pinNet['C1:0'],'ac',freq/10,freq*10,1)
        if (!window.traceFiles || !Engine.available || Math.abs(wave[120][2]+45)>1e-6) throw Error('bridge or RC')
        const raw = EXAMPLES.find(e=>e[0].endsWith('/simple_led.fzz'))[1]
        const file = new File([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))],'led.fzz')
        const parts = (await Fritzing.read(file)).project
        parts.parts.find(p=>p.id==='R1').value=470
        const dc = Engine.analyze(conductive(parts))
        if (!dc.ok || Math.abs(dc.readings.LED1.current-1/471)>1e-8) throw Error('FZZ or DC')
        if (!document.querySelector('#part15-meter') || document.querySelectorAll('#models15 image').length<41) throw Error('offline materials')
        const bench=Signals.bench()
        const p=Engine.analyze(bench).pinNet
        const rows=Signals.trace(bench,p['XSC1:1'],p['XSC1:2'],p['XSC1:0'],bench.parts[0].generator,4)
        if(Math.abs(Signals.summary(rows)[1].pp-1.408)>.005) throw Error('scope')
        if(!Recognition.marks('NE555P').length) throw Error('part markings')
        const d=demo(2)
        const pair=Modules.collect(d,new Set(['R1','R2']))
        const copies=Modules.expand(d,pair.circuit,'CH',1,2)
        const signals=Engine.analyze(conductive(copies.out)).pinNet
        if(copies.created.length!==4||signals['CH1_R1:1']===signals['CH2_R1:1']) throw Error('copied channels')
        Layout.partition(d,'sch')
        if(d.parts[0].sch.x>=d.parts[1].sch.x) throw Error('flow')
        await act('example10')
        const board10=Copper.pair(Copper.context(project),'D1','D2',.508,'DATA')
        const spec10=Copper.context(board10)
        const total10=Copper.length(Copper.points(board10.wires[0],spec10.pins))
        const tune10=Copper.tune(spec10,'D1',total10+5,4,4)
        if(Math.abs(tune10.actual-total10-5)>.0001) throw Error('differential length')
        const mb={...board10.board,mount11:Fixture.defaults}
        if(Fixture.read(Fixture.drawing(mb)).w!==91.44||Fixture.holes(mb).length!==4||!Fixture.drawing(mb,'jig').includes('POCKET')) throw Error('mechanical drawing')
        await act('room11')
        if(!document.querySelector('#r-width')) throw Error('assembly inspector')
        const strip12=Strip.plan(demo(1),{rows:18,cols:28,locks:[]})
        if(Strip.audit(strip12)!==5||Film.role('demo-F_Cu.gbr')!=='gtl') throw Error('assembly')
        const loop12=Integrity.loop(project,pinPositions(project,'pcb'),'D1','D2')
        if(Math.abs(loop12.area-503.2248)>.0001) throw Error('loop area')
        if(Benches.plan(demo(1)).used.size!==22||Controllers.library.length!==56||FLASH40.length!==41||Object.keys(BUTTON40).length!==56||!Controllers.library.some(p=>p.name==='ATtiny2313A')||LocatorNet.length!==8) throw Error('breadboard')
        const q13=demo(1),p13=q13.parts.find(Assembly.part)
        const tag13=Assembly.label(q13,p13,'sample')
        if(Assembly.unpack(q13,Assembly.scan(tag13)).p.id!==p13.id) throw Error('label')
        if(Photos.solve([{x:0,y:0},{x:40,y:0}],[{x:0,y:0},{x:20,y:0}])[0]!==2) throw Error('registration')
        return 'TraceGarden PASS'
        """
        webView.callAsyncJavaScript(test, arguments: [:], in: nil, in: .page) { result in
            switch result {
            case .success(let value):
                print(value)
                exit((value as? String) == "TraceGarden PASS" ? 0 : 2)
            case .failure(let error):
                print(error)
                exit(1)
            }
        }
    }

    private func navigationError(_ error: Error) {
        if CommandLine.arguments.contains("--self-test") {
            print("Navigation failed", error)
            exit(4)
        }
        let alert = NSAlert(error: error)
        alert.runModal()
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        navigationError(error)
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        navigationError(error)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if CommandLine.arguments.contains("--self-test") {
            print("Content process terminated")
            exit(5)
        }
        webView.reload()
    }

    private func installMenus() {
        let bar = NSMenu()
        NSApp.mainMenu = bar
        func menu(_ title: String) -> NSMenu {
            let item = NSMenuItem()
            bar.addItem(item)
            let sub = NSMenu(title: title)
            item.submenu = sub
            return sub
        }
        let app = menu("TraceGarden")
        app.addItem(withTitle: "关于 TraceGarden", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "隐藏 TraceGarden", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: "退出 TraceGarden", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let file = menu("文件")
        func command(_ group: NSMenu, _ title: String, _ name: String, _ key: String) {
            let item = group.addItem(withTitle: title, action: #selector(editorCommand(_:)), keyEquivalent: key)
            item.target = self
            item.representedObject = name
        }
        command(file, "新建工程", "blank", "n")
        command(file, "打开或导入…", "open", "o")
        command(file, "另存工程…", "save", "s")
        command(file, "导出…", "export", "e")
        command(file, "文件迁移与预检…", "transfer", "")
        let analysis = menu("分析")
        command(analysis, "工程分析", "desk", "")
        command(analysis, "示波器与信号源", "instruments", "")
        command(analysis, "信号分析", "signals", "")
        command(analysis, "交叉探查", "linked", "")
        command(analysis, "直流仿真", "run", "")
        command(analysis, "设计检查", "check", "")
        let edit = menu("编辑")
        command(edit, "撤销", "undo", "z")
        command(edit, "重做", "redo", "y")
        edit.addItem(.separator())
        for (title, action, key) in [("剪切", "cut:", "x"), ("拷贝", "copy:", "c"), ("粘贴", "paste:", "v"), ("全选", "selectAll:", "a")] {
            edit.addItem(withTitle: title, action: NSSelectorFromString(action), keyEquivalent: key)
        }
        let view = menu("视图")
        command(view, "适合画布", "fit", "0")
        command(view, "放大", "inZoom", "=")
        command(view, "缩小", "outZoom", "-")
        let win = menu("窗口")
        win.addItem(withTitle: "最小化", action: #selector(NSWindow.miniaturize(_:)), keyEquivalent: "m")
        win.addItem(withTitle: "关闭", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.windowsMenu = win
        command(menu("帮助"), "使用指南", "help", "?")
    }

    @objc private func editorCommand(_ sender: NSMenuItem) {
        guard let key = sender.representedObject as? String,
              ["blank","open","save","export","undo","redo","fit","inZoom","outZoom","help","transfer","signals","instruments","desk","linked","run","check"].contains(key)
        else { return }
        web.evaluateJavaScript("if(typeof runAction==='function'&&!document.querySelector('dialog[open]'))runAction('\(key)');")
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        let local = action.targetFrame?.isMainFrame == true && url?.isFileURL == true &&
            url?.resolvingSymlinksInPath().standardizedFileURL.path == entry.resolvingSymlinksInPath().standardizedFileURL.path
        if CommandLine.arguments.contains("--self-test") { print("Bundle entry allowed",local) }
        decisionHandler(local ? .allow : .cancel)
    }
    private func valid(_ text: String, _ allowed: Set<String>) -> Bool {
        let forbidden = CharacterSet(charactersIn: "\\/:*?\"<>|").union(.controlCharacters)
        return !text.isEmpty && text.utf8.count <= 255 &&
            text.rangeOfCharacter(from: forbidden) == nil &&
            allowed.contains((text as NSString).pathExtension.lowercased())
    }
    private func reset() {
        cursor = 0
        length = 0
        data = Data()
        name = nil
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        func result(_ status: String, _ extra: [String: Any] = [:]) {
            var body = extra
            body["status"] = status
            replyHandler(body, nil)
        }
        guard message.name == "tracegarden", message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.standardizedFileURL == entry.standardizedFileURL,
              message.webView === web, let request = message.body as? [String: Any],
              let op = request["op"] as? String else { result("format"); return }
        guard !busy else { result("busy"); return }
        switch op {
        case "website":
            let pages = ["site":"https://chenlaoshiyf.github.io/TraceGarden/",
                         "update":"https://chenlaoshiyf.github.io/TraceGarden/#download",
                         "repo":"https://github.com/ChenLaoshiYF/TraceGarden",
                         "platformio":"https://docs.platformio.org/en/latest/core/installation/index.html"]
            guard let key = request["key"] as? String, let address = pages[key],
                  let url = URL(string: address) else { result("format"); return }
            result(NSWorkspace.shared.open(url) ? "ok" : "browser")
        case "clear":
            reset()
            result("ok")
        case "open":
            reset()
            busy = true
            let panel = NSOpenPanel()
            panel.canChooseDirectories = false
            panel.allowsMultipleSelection = false
            panel.beginSheetModal(for: window) { [self] choice in
                defer { busy = false }
                guard choice == .OK, let url = panel.url else { result("cancel"); return }
                guard valid(url.lastPathComponent, inputs) else { result("format"); return }
                let granted = url.startAccessingSecurityScopedResource()
                defer { if granted { url.stopAccessingSecurityScopedResource() } }
                do {
                    guard try url.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile == true else {
                        result("read"); return
                    }
                    let file = try FileHandle(forReadingFrom: url)
                    defer { try? file.close() }
                    var bytes = Data()
                    while let next = try file.read(upToCount: chunk), !next.isEmpty {
                        guard bytes.count + next.count <= maxBytes else { result("size"); return }
                        bytes.append(next)
                    }
                    data = bytes
                    length = data.count
                    result("ok", ["name":url.lastPathComponent, "size":length])
                } catch { result("read") }
            }
        case "read":
            guard name == nil, let offset = request["offset"] as? Int, offset == cursor else { result("transfer"); return }
            let end = min(length,cursor+chunk)
            let part = data.subdata(in: cursor..<end)
            cursor = end
            result("ok", ["data":part.base64EncodedString()])
        case "start":
            reset()
            guard let bytes = request["size"] as? Int, (0...maxBytes).contains(bytes) else { result("size"); return }
            guard let filename = request["name"] as? String, valid(filename,outputs) else { result("format"); return }
            length = bytes
            name = filename
            result("ok")
        case "write":
            guard name != nil, let offset = request["offset"] as? Int, offset == cursor,
                  let text = request["data"] as? String, text.utf8.count <= chunk/3*4,
                  let part = Data(base64Encoded: text), part.count == min(chunk,length-cursor)
            else { result("transfer"); return }
            data.append(part)
            cursor = data.count
            result("ok")
        case "save":
            guard let filename = name, data.count == length else { result("transfer"); return }
            busy = true
            let panel = NSSavePanel()
            panel.nameFieldStringValue = filename
            panel.canCreateDirectories = true
            panel.beginSheetModal(for: window) { [self] choice in
                defer { busy = false; reset() }
                guard choice == .OK, let url = panel.url else { result("cancel"); return }
                guard valid(url.lastPathComponent,outputs) else { result("format"); return }
                let granted = url.startAccessingSecurityScopedResource()
                defer { if granted { url.stopAccessingSecurityScopedResource() } }
                do { try data.write(to:url,options:.atomic); result("ok") }
                catch { result("write") }
            }
        default: result("format")
        }
    }
}

@main
enum TraceEntry {
    @MainActor static func main() {
        let app = NSApplication.shared
        let delegate = TraceApplication()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        withExtendedLifetime(delegate) { app.run() }
    }
}
