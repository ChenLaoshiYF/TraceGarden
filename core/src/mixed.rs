//! Transient modified nodal analysis for clocked circuits. A GPIO drive is
//! held for the entire CPU tick. Only the analog state advances on substeps.
//! Wire ABI uses node 0 for reference, 1..=n for other nodes. The reference
//! slot is kept outside the linear solve; ideal sources add branch unknowns.
use super::{linear::Lu, Input};

const LEAK: f64 = 1e-11;
const MAX: usize = 192;

fn finite(i: &mut Input<'_>) -> Option<f64> {
    i.number().filter(|v| v.is_finite())
}
fn positive(i: &mut Input<'_>) -> Option<f64> {
    finite(i).filter(|v| *v > 0.)
}

#[derive(Clone, Copy)]
struct Pair(usize, usize);
impl Pair {
    fn parse(input: &mut Input<'_>, n: usize, m: usize) -> Option<Self> {
        let slot = |k: usize| k.checked_sub(1).unwrap_or(m);
        Some(Self(slot(input.index(n)?), slot(input.index(n)?)))
    }
    fn v(self, x: &[f64]) -> f64 {
        x[self.0] - x[self.1]
    }
    fn add(self, b: &mut [f64], i: f64) {
        b[self.0] += i;
        b[self.1] -= i;
    }
}
struct Matrix {
    a: Vec<f64>,
    m: usize,
}
impl Matrix {
    fn new(m: usize) -> Self {
        Self {
            a: vec![0.; m * m],
            m,
        }
    }
    fn at(&mut self, i: usize, j: usize, g: f64) {
        if i < self.m && j < self.m {
            self.a[i * self.m + j] += g;
        }
    }
    fn row(&mut self, i: usize, p: Pair, k: f64) {
        self.at(i, p.0, k);
        self.at(i, p.1, -k);
    }
    fn network(&mut self, p: Pair, g: f64) {
        self.row(p.0, p, g);
        self.row(p.1, p, -g);
    }
}

enum Device {
    Resistor,
    Capacitor,
    Inductor,
    Current,
    Diode(bool),
    Driver(f64),
}
struct Branch {
    p: Pair,
    device: Device,
    value: f64,
    history: f64,
    g: f64,
    current: f64,
}
impl Branch {
    fn offset(&self) -> f64 {
        match self.device {
            Device::Resistor | Device::Diode(false) => 0.,
            Device::Diode(true) => (LEAK - 1.) * self.value,
            Device::Capacitor => -self.g * self.history,
            Device::Inductor => self.history,
            Device::Current => self.value,
            Device::Driver(v) => -v * self.g,
        }
    }
    fn advance(&mut self, x: &[f64]) {
        let v = self.p.v(x);
        self.current = self.g * v + self.offset();
        self.history = match self.device {
            Device::Capacitor => v,
            Device::Inductor => self.current,
            Device::Diode(on) => u8::from(on) as f64,
            _ => 0.,
        };
    }
}

struct Amp {
    control: Pair,
    rails: Pair,
    gain: f64,
    memory: f64,
    last: f64,
    clamp: Option<usize>,
}
enum Stimulus<'a> {
    Voltage(&'a [f64]),
    Amplifier(Amp),
}
struct Source<'a> {
    p: Pair,
    model: Stimulus<'a>,
}
impl Source<'_> {
    fn stamp(&self, a: &mut Matrix, r: usize) {
        a.at(self.p.0, r, 1.);
        a.at(self.p.1, r, -1.);
        a.row(r, self.p, 1.);
        if let Stimulus::Amplifier(amp) = &self.model {
            if let Some(rail) = amp.clamp {
                a.at(r, rail, -1.);
            } else {
                a.row(r, self.p, amp.memory);
                a.row(r, amp.control, -amp.gain);
            }
        }
    }
    fn rhs(&self, step: usize) -> f64 {
        match &self.model {
            Stimulus::Voltage(v) => v[step],
            Stimulus::Amplifier(amp) if amp.clamp.is_none() => amp.memory * amp.last,
            _ => 0.,
        }
    }
}

// Input: n, branch count, source count, driver count, dt, steps.
// Each branch is [kind, positive, negative, value, previous state].
// Sources start with [kind, positive, negative], followed by step voltages
// or [in+, in-, low rail, high rail, gain, GBW, last output].
// Each driver is [pin, common, voltage, output impedance].
// Result: status, node potentials, source currents, (current, state) per branch.
pub(super) fn solve(i: &mut Input<'_>) -> Option<Vec<f64>> {
    let n = i.index(MAX)?;
    let nb = i.index(4096)?;
    let ns = i.index(MAX - n)?;
    let nd = i.index(4096)?;
    let dt = positive(i)?;
    let steps = i.index(64)?;
    if steps == 0 {
        return None;
    }
    let m = n + ns;
    let mut branches = Vec::with_capacity(nb + nd);
    let mut nonlinear = 0;
    for _ in 0..nb {
        let kind = i.index(4)?;
        let p = Pair::parse(i, n, m)?;
        let v = if kind == 3 { finite(i)? } else { positive(i)? };
        let history = finite(i)?;
        let (device, g) = match kind {
            0 => (Device::Resistor, 1. / v),
            1 => (Device::Capacitor, v / dt),
            2 => (Device::Inductor, dt / v),
            3 => (Device::Current, 0.),
            _ => {
                nonlinear += 1;
                (
                    Device::Diode(history != 0.),
                    if history != 0. { 1. } else { LEAK },
                )
            }
        };
        branches.push(Branch {
            p,
            device,
            value: v,
            history,
            g,
            current: 0.,
        });
    }
    let mut sources = Vec::with_capacity(ns);
    for _ in 0..ns {
        let amp = i.index(1)? != 0;
        let p = Pair::parse(i, n, m)?;
        let model = if amp {
            nonlinear += 1;
            let control = Pair::parse(i, n, m)?;
            let rails = Pair::parse(i, n, m)?;
            let gain = positive(i)?;
            let gbw = positive(i)?;
            let last = finite(i)?;
            let memory = gain / (std::f64::consts::TAU * gbw * dt);
            if !memory.is_finite() {
                return None;
            }
            Stimulus::Amplifier(Amp {
                control,
                rails,
                gain,
                memory,
                last,
                clamp: None,
            })
        } else {
            let v = i.0.as_slice().get(..steps)?;
            if !v.iter().all(|x| x.is_finite()) {
                return None;
            }
            i.0.nth(steps - 1)?;
            Stimulus::Voltage(v)
        };
        sources.push(Source { p, model });
    }
    for _ in 0..nd {
        let p = Pair::parse(i, n, m)?;
        let v = finite(i)?;
        let g = 1. / positive(i)?;
        branches.push(Branch {
            p,
            device: Device::Driver(v),
            value: 0.,
            history: 0.,
            g,
            current: 0.,
        });
    }
    if i.0.len() != 0 {
        return None;
    }
    let mut factors = None;
    let mut x = vec![0.; m + 1];
    let limit = (nonlinear * 2 + 8).clamp(18, 128);
    let mut budget = 256_000_000usize;
    for s in 0..steps {
        for iter in 0..limit {
            if factors.is_none() {
                budget = match budget.checked_sub(m * m * m) {
                    Some(v) => v,
                    None => return Some(vec![4.]),
                };
                let mut matrix = Matrix::new(m);
                for b in &branches {
                    matrix.network(b.p, b.g);
                }
                for (k, src) in sources.iter().enumerate() {
                    src.stamp(&mut matrix, n + k);
                }
                factors = Lu::factor(matrix.a, m);
            }
            x.fill(0.);
            for b in &branches {
                b.p.add(&mut x, -b.offset());
            }
            for (k, src) in sources.iter().enumerate() {
                x[n + k] = src.rhs(s);
            }
            x[m] = 0.;
            if factors
                .as_ref()
                .and_then(|lu| lu.solve(&mut x[..m]))
                .is_none()
            {
                return Some(vec![1.]);
            }
            let mut changed = false;
            for b in &mut branches {
                if let Device::Diode(on) = &mut b.device {
                    let delta = b.p.v(&x) - b.value;
                    if delta.abs() > 1e-12 && (delta > 0.) != *on {
                        *on = delta > 0.;
                        b.g = if *on { 1. } else { LEAK };
                        changed = true;
                    }
                }
            }
            for (k, src) in sources.iter_mut().enumerate() {
                let Stimulus::Amplifier(amp) = &mut src.model else {
                    continue;
                };
                let Pair(lo, hi) = amp.rails;
                if x[hi] <= x[lo] {
                    return Some(vec![2., k as f64]);
                }
                let demand =
                    (amp.gain * amp.control.v(&x) + amp.memory * amp.last) / (1. + amp.memory);
                let mode = if demand < x[lo] - 1e-8 {
                    Some(lo)
                } else if demand > x[hi] + 1e-8 {
                    Some(hi)
                } else {
                    None
                };
                if mode != amp.clamp {
                    amp.clamp = mode;
                    changed = true;
                }
            }
            if !changed {
                break;
            }
            if iter + 1 == limit {
                return Some(vec![3.]);
            }
            factors = None;
        }
        for b in &mut branches[..nb] {
            b.advance(&x);
        }
        for src in &mut sources {
            if let Stimulus::Amplifier(amp) = &mut src.model {
                amp.last = src.p.v(&x);
            }
        }
    }
    let mut result = Vec::with_capacity(1 + m + 2 * nb);
    result.push(0.);
    result.extend_from_slice(&x[..m]);
    for b in &branches[..nb] {
        result.extend([b.current, b.history]);
    }
    result.iter().all(|x| x.is_finite()).then_some(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn run(a: &[f64]) -> Vec<f64> {
        solve(&mut Input(a.iter())).unwrap()
    }
    #[test]
    fn rc_held_drive_and_continuation() {
        for steps in [1, 2, 4, 8, 16, 32, 64] {
            let dt = 1e-6 / (steps as f64);
            let mut data = [
                2.,
                2.,
                0.,
                1.,
                dt,
                steps as f64,
                0.,
                1.,
                2.,
                1000.,
                0.,
                1.,
                2.,
                0.,
                2.2e-9,
                0.,
                1.,
                0.,
                5.,
                33.,
            ];
            for k in 1..=12 {
                let x = run(&data);
                let expected = 5. * (1. - (1. + dt / (1033. * 2.2e-9)).powi(-steps * k));
                assert!((expected - x[2]).abs() < 2e-12);
                assert!((x[3] - x[5]).abs() < 1e-12);
                data[15] = x[6];
            }
        }
    }
    #[test]
    fn inductor_rl_and_source_current() {
        let data = [
            2., 2., 1., 0., 1e-3, 2., 0., 1., 2., 100., 0., 2., 2., 0., 0.1, 0., 0., 1., 0., 4., 4.,
        ];
        let x = run(&data);
        assert!((x[2] - 1.).abs() < 1e-12 && (x[3] + 0.03).abs() < 1e-12);
        assert!((x[7] - 0.03).abs() < 1e-12);
    }
    #[test]
    fn led_changes_state_within_tick() {
        let data = [
            2., 2., 1., 0., 1e-6, 3., 0., 1., 2., 329., 0., 4., 2., 0., 2., 0., 0., 1., 0., 5.,
            -3., 5.,
        ];
        let x = run(&data);
        assert_eq!(x[7], 1.);
        assert!((x[6] - 3. / 330.).abs() < 1e-10);
        assert!((x[3] + x[6]).abs() < 1e-12);
    }
    #[test]
    fn opamp_clamps_and_rejects_reversed_rails() {
        let mut data = [
            3., 0., 3., 0., 1e-6, 2., 0., 1., 0., 5., 5., 0., 2., 0., 0., 1., 1., 3., 0., 2., 0.,
            0., 1., 1e5, 1e6, 0.,
        ];
        assert_eq!(run(&data)[3], 5.);
        data.swap(21, 22);
        assert_eq!(run(&data), [2., 2.]);
    }
    #[test]
    fn invalid_is_not_zero() {
        assert_eq!(run(&[1., 0., 0., 0., 1e-3, 1.]), [1.]);
        for a in [
            [1., 0., 0., 0., 0., 1.],
            [1., 0., 0., 0., 1e-3, 0.],
            [1., 0., 0., 0., 1e-3, 65.],
            [0., 0., 0., 0., f64::NAN, 1.],
        ] {
            assert!(solve(&mut Input(a.iter())).is_none());
        }
        let a = [1., 1., 0., 0., 1e-3, 1., 0., 1., 0., 100., 0.];
        for k in 0..a.len() {
            assert!(solve(&mut Input(a[..k].iter())).is_none());
        }
    }
}
