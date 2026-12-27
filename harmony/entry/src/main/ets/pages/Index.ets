import { common } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { webview } from '@kit.ArkWeb';
import { TracePicker } from '../files/TracePicker';

const EDITOR: string = 'resource://rawfile/index.html';
const PERMISSION: string = '{"javascriptProxyPermission":{"urlPermissionList":' +
  '[{"scheme":"resource","host":"rawfile","port":"","path":"/index.html"}]}}';

@Entry
@Component
struct Index {
  private controller: webview.WebviewController = new webview.WebviewController();
  private files: TracePicker = new TracePicker();

  @State private topInset: number = 36;
  @State private bottomInset: number = 24;
  private host?: window.Window;
  private active: boolean = false;
  private refreshInsets = (): void => {
    if (!this.host) return;
    const system = this.host.getWindowAvoidArea(window.AvoidAreaType.TYPE_SYSTEM);
    const nav = this.host.getWindowAvoidArea(window.AvoidAreaType.TYPE_NAVIGATION_INDICATOR);
    const ui = this.getUIContext();
    // Some OpenHarmony desktop shells draw the system bars but report empty avoid areas.
    this.topInset = ui.px2vp(system.topRect.height) || 36;
    this.bottomInset = ui.px2vp(Math.max(system.bottomRect.height, nav.bottomRect.height)) || 24;
  };

  aboutToAppear(): void {
    this.active = true;
    const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
    this.files.attach(context);
    window.getLastWindow(context).then((host: window.Window) => {
      if (!this.active) return;
      this.host = host;
      host.setWindowSystemBarProperties({
        statusBarContentColor: '#FFFFFF',
        navigationBarContentColor: '#FFFFFF'
      }).catch(() => console.warn('System bar colors unavailable'));
      host.on('avoidAreaChange', this.refreshInsets);
      this.refreshInsets();
    }).catch(() => console.warn('Window insets unavailable'));
  }

  aboutToDisappear(): void {
    this.active = false;
    this.host?.off('avoidAreaChange', this.refreshInsets);
    this.host = undefined;
    this.files.clear();
  }

  build() {
    Column() {
      Web({ src: EDITOR, controller: this.controller })
        .width('100%')
        .height('100%')
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .fileAccess(false)
        .blockNetwork(true)
        .multiWindowAccess(false)
        .allowWindowOpenMethod(false)
        .keyboardAvoidMode(WebKeyboardAvoidMode.RESIZE_CONTENT)
        .onLoadIntercept((event) => {
          if (!event) {
            return true;
          }
          return event.data.getRequestUrl().split('#')[0] !== EDITOR;
        })
        .javaScriptProxy({
          object: this.files,
          name: 'TracePicker',
          methodList: ['pick', 'readBlock', 'prepare', 'appendBlock', 'commit', 'clear', 'website'],
          controller: this.controller,
          permission: PERMISSION
        })
    }
    .width('100%')
    .height('100%')
    .padding({ top: this.topInset, bottom: this.bottomInset })
    .backgroundColor($r('app.color.launch_background'))
  }
}
