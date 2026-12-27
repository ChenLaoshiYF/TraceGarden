//! TraceGarden circuit solver and two-layer orthogonal router.
//! All coordinates and electrical parameters are transferred as f64 arrays.

mod board_exchange;
mod board_rules;
mod breadboard;
mod clearance;
mod dc;
mod fritzing;
mod keepout;
mod linear;
mod mixed;
mod router;
mod scope;
mod shove;
mod spatial;
mod spectrum;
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
    if len > 360_001 {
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
        let output = compute(task, &buf);
        *buf = output.unwrap_or_default();
        buf.len()
    })
}

/// Pure native API, using the same bounded packets as the Wasm bridge.
/// It borrows the request, owns its result and has no shared session state.
/// Unknown commands and invalid packets return None.
pub fn compute(task: u32, packet: &[f64]) -> Option<Vec<f64>> {
    if packet.len() > 360_001 {
        return None;
    }
    let mut input = Input(packet.iter());
    match task {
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
        12 => router::improve(&mut input),
        13 => clearance::check(&mut input),
        14 => scope::measure(&mut input),
        15 => fritzing::sockets(&mut input),
        16 => fritzing::cables(&mut input),
        17 => fritzing::compare(&mut input),
        18 => fritzing::pose(&mut input),
        19 => fritzing::dock(&mut input),
        20 => dc::analyze_devices(&mut input),
        21 => spectrum::spectrum(&mut input),
        22 => spectrum::correlate(&mut input),
        23 => scope::wide(&mut input),
        24 => board_rules::audit(&mut input),
        25 => shove::plan(&mut input),
        26 => keepout::audit(&mut input),
        _ => None,
    }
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
