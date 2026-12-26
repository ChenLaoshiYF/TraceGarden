"""Build gate for the WebAssembly v1 reserved bytes required by WebView 83.

Walk the code section, never search byte patterns in data, local declarations,
constants or immediates. The native WebAssembly runtime still validates types.
See W3C WebAssembly Core 1.0, sections 5.4 and 5.5.13.
"""
import base64
import re


class Reader:
    def __init__(self, data, start=0, end=None):
        self.data, self.pos, self.end = data, start, len(data) if end is None else end

    def take(self, n=1):
        end = self.pos + n
        if end > self.end:
            raise ValueError(f"Truncated WASM at +{self.pos}")
        self.pos = end
        return end - n

    def byte(self):
        return self.data[self.take()]

    def leb(self, limit=5):
        result = 0
        for i in range(limit):
            b = self.byte()
            result |= (b & 127) << (7 * i)
            if b < 128:
                return result
        raise ValueError(f"Invalid LEB128 at +{self.pos}")

    def section(self):
        n = self.leb()
        return Reader(self.data, self.take(n), self.pos)

    def reserved_zero(self, name):
        if self.byte() != 0:
            raise ValueError(f"{name} at +{self.pos-1} needs one literal zero for "
                             "WebView 83. Rebuild with python tools/build.py without --wasm.")


def _body(r):
    for _ in range(r.leb()):
        r.leb()
        r.take()
    indirect = 0
    while r.pos < r.end:
        op = r.byte()
        if op in (0x02, 0x03, 0x04, 0x0c, 0x0d, 0x10, 0x41, 0x42) or 0x20 <= op <= 0x24:
            r.leb(10 if op == 0x42 else 5)
        elif op == 0x0e:
            for _ in range(r.leb() + 1):
                r.leb()
        elif op == 0x11:
            r.leb()
            r.reserved_zero("call_indirect table index")
            indirect += 1
        elif 0x28 <= op <= 0x3e:
            r.leb()
            r.leb()
        elif op in (0x3f, 0x40):
            r.reserved_zero("memory index")
        elif op in (0x43, 0x44):
            r.take(4 if op == 0x43 else 8)
        elif op == 0xfc:
            sub = r.leb()
            if sub == 8:
                r.leb()
                r.reserved_zero("memory.init")
            elif sub == 9:
                r.leb()
            elif sub in (10, 11):
                r.reserved_zero("memory.copy/fill")
                if sub == 10:
                    r.reserved_zero("memory.copy source")
            elif sub > 7:
                raise ValueError(f"Unverified 0xfc opcode {sub} at +{r.pos}")
        elif op not in (0, 1, 5, 11, 15, 26, 27) and not 0x45 <= op <= 0xc4:
            raise ValueError(f"Unverified WASM opcode 0x{op:02x} at +{r.pos-1}")
    if r.data[r.end-1] != 11:
        raise ValueError("WASM function missing end")
    return indirect


def check(data):
    if data[:8] != b'\0asm\1\0\0\0':
        raise ValueError("Invalid WASM v1 header")
    r = Reader(data, 8)
    bodies = calls = 0
    while r.pos < r.end:
        tag = r.byte()
        section = r.section()
        if tag != 10:
            continue
        if bodies:
            raise ValueError("Duplicate code section")
        bodies = section.leb()
        for _ in range(bodies):
            calls += _body(section.section())
        if section.pos != section.end:
            raise ValueError("Trailing bytes in code section")
    if bodies == 0:
        raise ValueError("Missing Rust code section")
    return bodies, calls


def embedded(html):
    match = re.search(r"const CORE_WASM='([A-Za-z0-9+/=]+)';", html)
    if not match:
        raise ValueError("Missing CORE_WASM")
    data = base64.b64decode(match[1], validate=True)
    check(data)
    return data
