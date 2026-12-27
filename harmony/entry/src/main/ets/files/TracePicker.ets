import { common } from '@kit.AbilityKit';
import { util } from '@kit.ArkTS';
import { fileIo as fs, fileUri, picker } from '@kit.CoreFileKit';

const LIMIT: number = 16 * 1024 * 1024;
const BLOCK: number = 24 * 1024;
const INPUTS: string[] = ['.tgarden', '.dxf', '.svg', '.step', '.stp', '.zip', '.gtp', '.gbp', '.json', '.fz', '.fzz', '.fzp', '.fzpz', '.fzb', '.fzbz', '.ino','.ms10', '.ms11', '.ms12', '.ms13', '.ms14', '.ms15', '.ms16', '.ms17', '.ms18', '.ms19', '.kicad_pcb', '.kicad_sch', '.brd', '.sch', '.cir', '.sp', '.spice', '.net', '.asc', '.gbr', '.gtl', '.gbl', '.gko', '.gm1', '.gts', '.gbs', '.gto', '.gbo', '.drl', '.jpg', '.jpeg', '.png', '.pdf', '.webp'];
const OUTPUTS: string[] = ['.tgarden', '.dxf', '.svg', '.csv', '.json', '.zip', '.fz', '.fzz', '.fzpz', '.ino', '.png', '.cir','.ms10', '.ms11', '.ms12', '.ms13', '.ms14', '.ms15', '.ms16', '.ms17', '.ms18', '.ms19', '.kicad_pcb', '.kicad_sch', '.brd', '.sch', '.sp', '.spice', '.net', '.asc', '.gbr', '.gtl', '.gbl', '.gko', '.gm1', '.gts', '.gbs', '.gto', '.gbo', '.drl'];
const ILLEGAL: RegExp = new RegExp('[\\\\/:*?"<>|\\x00-\\x1f\\x7f]');
const BASE64: RegExp = new RegExp('^[A-Za-z0-9+/]+={0,2}$');

class OpenFileInfo {
  name: string;
  size: number;

  constructor(name: string, size: number) {
    this.name = name;
    this.size = size;
  }
}

function allowed(name: string, suffixes: string[]): boolean {
  if (typeof name !== 'string' || name.length > 255 || name.trim() !== name || ILLEGAL.test(name)) {
    return false;
  }
  const dot: number = name.lastIndexOf('.');
  return dot > 0 && suffixes.includes(name.slice(dot).toLowerCase());
}

// The web side can supply only file bytes and a suggested name. Only
// DocumentViewPicker can provide a URI, and the URI never crosses the bridge.
export class TracePicker {
  private host?: common.UIAbilityContext;
  private chooser?: picker.DocumentViewPicker;
  private base64: util.Base64Helper = new util.Base64Helper();
  private busy: boolean = false;
  private name: string = '';
  private bytes: Uint8Array = new Uint8Array(0);
  private cursor: number = 0;

  attach(context: common.UIAbilityContext): void {
    this.host = context;
    this.chooser = new picker.DocumentViewPicker(context);
  }

  async website(key: string): Promise<string> {
    if (!this.host) return 'browser';
    let url: string = '';
    switch (key) {
      case 'site': url = 'https://chenlaoshiyf.github.io/TraceGarden/'; break;
      case 'update': url = 'https://chenlaoshiyf.github.io/TraceGarden/#download'; break;
      case 'repo': url = 'https://github.com/ChenLaoshiYF/TraceGarden'; break;
      case 'platformio': url = 'https://docs.platformio.org/en/latest/core/installation/index.html'; break;
      default: return 'format';
    }
    try {
      await this.host.openLink(url, { appLinkingOnly: false });
      return 'ok';
    } catch (_) {
      return 'browser';
    }
  }

  clear(): void {
    if (!this.busy) {
      this.bytes = new Uint8Array(0);
      this.name = '';
      this.cursor = 0;
    }
  }

  async pick(): Promise<string> {
    if (this.busy || !this.chooser) {
      return 'busy';
    }
    this.clear();
    this.busy = true;
    try {
      const options = new picker.DocumentSelectOptions();
      options.maxSelectNumber = 1;
      options.fileSuffixFilters = ['迹光工程、元件与程序|' + INPUTS.join(',')];
      const uris: string[] = await this.chooser.select(options);
      if (uris.length === 0) {
        return 'cancel';
      }
      const name: string = new fileUri.FileUri(uris[0]).name;
      if (!allowed(name, INPUTS)) {
        return 'format';
      }
      const file = await fs.open(uris[0], fs.OpenMode.READ_ONLY);
      try {
        const size: number = (await fs.stat(file.fd)).size;
        if (!Number.isSafeInteger(size) || size < 0 || size > LIMIT) {
          return 'size';
        }
        const bytes = new Uint8Array(size);
        let offset: number = 0;
        while (offset < size) {
          const block = new ArrayBuffer(Math.min(size - offset, 256 * 1024));
          const count: number = await fs.read(file.fd, block, { offset: offset });
          if (count <= 0 || count > block.byteLength) {
            return 'read';
          }
          bytes.set(new Uint8Array(block, 0, count), offset);
          offset += count;
        }
        this.bytes = bytes;
        return JSON.stringify(new OpenFileInfo(name, size));
      } finally {
        await fs.close(file);
      }
    } catch {
      return 'read';
    } finally {
      this.busy = false;
    }
  }

  readBlock(offset: number): string {
    if (this.busy || this.name !== '' || !Number.isSafeInteger(offset) ||
      offset < 0 || offset >= this.bytes.length) {
      return '';
    }
    return this.base64.encodeToStringSync(this.bytes.slice(offset, offset + BLOCK));
  }

  prepare(name: string, size: number): boolean {
    if (this.busy || !allowed(name, OUTPUTS) || !Number.isSafeInteger(size) || size < 0 || size > LIMIT) {
      return false;
    }
    this.clear();
    this.name = name;
    this.bytes = new Uint8Array(size);
    return true;
  }

  appendBlock(offset: number, data: string): boolean {
    if (this.busy || this.name === '' || this.cursor !== offset || typeof data !== 'string' ||
      data.length > 32768 || data.length % 4 !== 0 || !BASE64.test(data)) {
      return false;
    }
    try {
      const block: Uint8Array = this.base64.decodeSync(data);
      if (block.length !== Math.min(BLOCK, this.bytes.length - offset) || block.length === 0) {
        return false;
      }
      this.bytes.set(block, offset);
      this.cursor += block.length;
      return true;
    } catch {
      return false;
    }
  }

  async commit(): Promise<string> {
    if (this.busy || !this.chooser) {
      return 'busy';
    }
    if (this.name === '' || this.cursor !== this.bytes.length) {
      return 'transfer';
    }
    this.busy = true;
    try {
      const options = new picker.DocumentSaveOptions();
      options.newFileNames = [this.name];
      const uris: string[] = await this.chooser.save(options);
      if (uris.length === 0) {
        return 'cancel';
      }
      const file = await fs.open(uris[0], fs.OpenMode.READ_WRITE | fs.OpenMode.TRUNC);
      try {
        let offset: number = 0;
        while (offset < this.bytes.length) {
          const block = new ArrayBuffer(Math.min(this.bytes.length - offset, 256 * 1024));
          new Uint8Array(block).set(this.bytes.subarray(offset, offset + block.byteLength));
          const count: number = await fs.write(file.fd, block, { offset: offset });
          if (count <= 0 || count > block.byteLength) {
            return 'write';
          }
          offset += count;
        }
        return 'ok';
      } finally {
        await fs.close(file);
      }
    } catch {
      return 'write';
    } finally {
      this.busy = false;
      this.clear();
    }
  }
}
