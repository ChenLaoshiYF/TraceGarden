"""Minimal function bodies plus the actual bundled Rust kernel."""
from pathlib import Path
import sys
import unittest

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'tools'))
from wasm_compat import check, embedded


def block(data):
    assert len(data) < 128
    return bytes([len(data)]) + data


def single(ops):
    return (b'\0asm\1\0\0\0' + b'\x00' + block(b'\x00\x11\x00\x80\x00') +
            b'\x0a' + block(b'\1' + block(b'\0' + ops + b'\x0b')))


class WebView83(unittest.TestCase):
    def test_embedded(self):
        data = embedded((root / 'harmony/entry/src/main/resources/rawfile/index.html').read_text('utf8'))
        bodies, calls = check(data)
        self.assertGreater(bodies, 0)
        print(f"WebView 83 decoder checked {bodies} WASM bodies and {calls} indirect calls")

    def test_skip_const_data_immediates(self):
        self.assertEqual(check(single(b'\x43\x11\0\x80\0\x1a\x41\x11\x1a')), (1, 0))

    def test_padded_type_index(self):
        self.assertEqual(check(single(b'\x11\x80\x80\x80\x80\0\0')), (1, 1))

    def test_padded_reserved_index(self):
        with self.assertRaisesRegex(ValueError, "call_indirect table index"):
            check(single(b'\x11\x80\x80\x80\x80\0\x80\x80\x80\x80\0'))

    def test_bad_memory_index(self):
        with self.assertRaisesRegex(ValueError, "memory index"):
            check(single(b'\x3f\x80\0'))

    def test_truncated(self):
        with self.assertRaises(ValueError):
            check(single(b'\x11\0\0')[:-1])


if __name__ == '__main__':
    unittest.main()
