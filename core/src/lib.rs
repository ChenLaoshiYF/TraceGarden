//! TraceGarden circuit solver and two-layer orthogonal router.
//! All coordinates and electrical parameters are transferred as f64 arrays.

mod breadboard;
mod dc;
mod linear;
mod mixed;
mod router;
mod spatial;
#[cfg(test)]
mod tests;
mod tuning;
mod union;

use std::cell::RefCell;

// The JS caller fills a freshly acquired view, then runs one synchronous operation.
// An export can grow WebAssembly memory, so old views must never be reused.
thread_local! {
    static BUFFER: RefCell<Vec<f64>> = const { RefCell::new(Vec::new()) };
}

#[no_mangle]
pub extern "C" fn prepare(len: usize) -> *mut f64 {
    if len > 200_000 {
        return std::ptr::null_mut();
    }
    BUFFER.with(|cell| {
        let mut buf = cell.borrow_mut();
        buf.clear();
        buf.resize(len, 0.);
        buf.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn result_ptr() -> *const f64 {
    BUFFER.with(|cell| cell.borrow().as_ptr())
}

#[no_mangle]
pub extern "C" fn execute(task: u32) -> usize {
    BUFFER.with(|cell| {
        let mut buf = cell.borrow_mut();
        let mut input = Input(buf.iter());
        let output = match task {
            1 => dc::analyze(&mut input),
            2 => router::route(&mut input),
            3 => tuning::tune(&mut input),
            4 => breadboard::contacts(&mut input),
            5 => breadboard::allocate(&mut input),
            6 => breadboard::preserve(&mut input),
            7 => mixed::solve(&mut input),
            8 => linear::linear(&mut input),
            9 => spatial::coverage(&mut input),
            10 => spatial::snap(&mut input),
            11 => spatial::form(&mut input),
            _ => None,
        };
        *buf = output.unwrap_or_default();
        buf.len()
    })
}

struct Input<'a>(std::slice::Iter<'a, f64>);

impl Input<'_> {
    fn number(&mut self) -> Option<f64> {
        self.0.next().copied()
    }
    fn index(&mut self, max: usize) -> Option<usize> {
        let n = self.number()?;
        (n >= 0. && n <= max as f64 && n.fract() == 0.).then_some(n as usize)
    }
}
