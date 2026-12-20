import { common } from '@kit.AbilityKit';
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

  aboutToAppear(): void {
    this.files.attach(getContext(this) as common.UIAbilityContext);
  }

  aboutToDisappear(): void {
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
          methodList: ['pick', 'readBlock', 'prepare', 'appendBlock', 'commit', 'clear'],
          controller: this.controller,
          permission: PERMISSION
        })
    }
    .width('100%')
    .height('100%')
    .backgroundColor($r('app.color.launch_background'))
  }
}
