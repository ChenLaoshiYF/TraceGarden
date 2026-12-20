//! DC operating point by modified nodal analysis (MNA).
//! One reference per conductive island. Open branches never fix a floating voltage.
use crate::{union::Union, Input};

const BATTERY: usize = 1;
const RESISTOR: usize = 2;
const LED: usize = 3;
const DIODE: usize = 4;
const SWITCH: usize = 5;
const CAPACITOR: usize = 6;
const INDUCTOR: usize = 7;
const GROUND: usize = 8;
const BJT_LEAK: f64 = 1e-13;
const NPN: usize = 9;
const PNP: usize = 10;
const POT: usize = 11;
const VOLTMETER: usize = 12;
const AMMETER: usize = 13;
const CURRENT: usize = 14;
const VCVS: usize = 15;
const OHMMETER: usize = 16;
const JUNCTION: usize = 17;
const SCOPE: usize = 18;
const UNKNOWN: usize = 0;
const MAX_PINS: usize = 32768;
const MAX_UNKNOWNS: usize = 192;
const R_CLOSED: f64 = 0.001;
const R_FORWARD: f64 = 1.;
const G_REVERSE: f64 = 1e-11;

struct Part {
    kind: usize,
    value: f64,
    tap: f64,
    first: usize,
    count: usize,
}

#[derive(Clone, Copy)]
struct Branch {
    part: usize,
    kind: usize,
    value: f64,
    a: usize,
    b: usize,
    ctrl: [usize; 2],
}

impl Branch {
    fn sign(&self) -> f64 {
        if self.kind == PNP {
            -1.
        } else {
            1.
        }
    }
    fn voltage_source(&self) -> bool {
        matches!(self.kind, BATTERY | VCVS)
    }
    // Direction-normalized collector current with a finite saturation slope.
    fn bjt(&self, vce: f64, vbe: f64) -> (u8, f64) {
        let base = ((self.sign() * vbe - 0.65) / 100.).max(0.);
        let limit = ((self.sign() * vce - 0.15) / 2.).max(0.);
        let state = if base == 0. {
            0
        } else if limit == 0. {
            1
        } else if limit < self.value * base {
            2
        } else {
            3
        };
        (
            state,
            self.sign() * limit.min(self.value * base) + BJT_LEAK * vce,
        )
    }

    fn open(&self) -> bool {
        self.kind == CAPACITOR || (self.kind == SWITCH && self.value == 0.)
    }
    fn nonlinear(&self) -> bool {
        matches!(self.kind, DIODE | LED)
    }
    /// i = g * (v - offset) in the active region.
    fn linearize(&self, on: bool) -> (f64, f64) {
        match self.kind {
            RESISTOR => (1. / self.value.max(R_CLOSED), 0.),
            SWITCH | INDUCTOR => (1. / R_CLOSED, 0.),
            LED | DIODE if on => (1. / R_FORWARD, self.value),
            LED | DIODE => (G_REVERSE, 0.),
            _ => (0., 0.),
        }
    }
}

#[derive(Default)]
struct Island {
    nodes: Vec<usize>,
    branches: Vec<Branch>,
    sources: usize,
    short: bool,
}

/// Input: part count, wire count, (kind, pin count, value)*, (a, b)*.
/// Output: solved, net count, pin-to-net*, net voltage*, (V,I)*, (code,index,detail)*.
/// NaN means no DC measurement is available.
pub(crate) fn analyze(input: &mut Input) -> Option<Vec<f64>> {
    let part_count = input.index(4096)?;
    let wires = input.index(16384)?;
    let mut parts = Vec::with_capacity(part_count);
    let mut total = 0;
    for _ in 0..part_count {
        let kind = input.index(SCOPE)?;
        let count = input.index(MAX_PINS - total)?;
        let value = input.number()?;
        parts.push(Part {
            kind,
            value,
            tap: if kind == POT { input.number()? } else { 0. },
            first: total,
            count,
        });
        total += count;
    }

    let mut issues = Vec::new();
    let mut issue = |code: u32, idx: usize, detail: f64| {
        issues.extend([code as f64, idx as f64, detail]);
    };
    let mut links = Union::new(total);
    let mut degree = vec![0u32; total];
    let mut ground_pin = None;
    for p in &parts {
        if p.kind == GROUND && p.count == 1 {
            if let Some(g) = ground_pin {
                links.join(g, p.first);
            }
            ground_pin = Some(p.first);
        }
    }
    let mut seen = std::collections::BTreeSet::new();
    let mut ok = true;
    for i in 0..wires {
        let a = input.index(total)?;
        let b = input.index(total)?;
        if a == total || b == total {
            issue(4, i, 0.);
            ok = false;
        } else if a == b {
            issue(5, i, 0.);
        } else if !seen.insert((a.min(b), a.max(b))) {
            issue(6, i, 0.);
        } else {
            links.join(a, b);
            degree[a] += 1;
            degree[b] += 1;
        }
    }
    let (net, count) = links.labels();
    let ground = ground_pin.map(|p| net[p]);
    let mut conducting = Union::new(count);
    let mut shorts = Union::new(count);
    let mut branches = Vec::new();

    for (i, p) in parts.iter().enumerate() {
        if p.kind == UNKNOWN {
            issue(1, i, 0.);
            continue;
        }
        let required = match p.kind {
            GROUND | JUNCTION => 1,
            NPN | PNP | POT | VOLTMETER | AMMETER | OHMMETER | SCOPE => 3,
            VCVS => 4,
            _ => 2,
        };
        if p.count != required {
            issue(2, i, required as f64);
            ok = false;
            continue;
        }
        let loose = degree[p.first..p.first + p.count]
            .iter()
            .enumerate()
            .filter(|(i, d)| {
                **d == 0 && !matches!((p.kind, *i), (VOLTMETER | OHMMETER, 2) | (AMMETER, 1))
            })
            .count();
        if loose != 0 {
            issue(7, i, loose as f64);
        }
        if matches!(p.kind, GROUND | JUNCTION | SCOPE) {
            continue;
        }
        let valid = p.value.is_finite()
            && match p.kind {
                BATTERY | CURRENT | VCVS => p.value.abs() <= 1e6,
                NPN | PNP => (0.1..=1e5).contains(&p.value),
                POT => (0.001..=1e12).contains(&p.value) && (0.0..=1.0).contains(&p.tap),
                OHMMETER => {
                    p.value == 1.
                        && !parts.iter().enumerate().any(|(j, p)| {
                            i != j && matches!(p.kind, BATTERY | CURRENT | VCVS | OHMMETER)
                        })
                }
                VOLTMETER | AMMETER => (0.001..=1e12).contains(&p.value),
                RESISTOR => (0.0..=1e12).contains(&p.value),
                SWITCH => p.value == 0. || p.value == 1.,
                LED | DIODE => (0.0..=100.).contains(&p.value),
                _ => p.value >= 0.,
            };
        if !valid {
            issue(3, i, 0.);
            ok = false;
            continue;
        }
        let a = net[p.first];
        let b = net[p.first + 1];
        // Keep all physical pin indices intact, including unused meter sockets.
        if p.kind == POT {
            let end = net[p.first + 2];
            for (first, last, f) in [(end, b, 1. - p.tap), (b, a, p.tap)] {
                conducting.join(first, last);
                branches.push(Branch {
                    part: i,
                    kind: RESISTOR,
                    value: (p.value * f).max(R_CLOSED),
                    a: first,
                    b: last,
                    ctrl: [0, 0],
                });
            }
            continue;
        }
        let (a, b, kind, ctrl) = match p.kind {
            OHMMETER => (b, a, BATTERY, [0, 0]),
            VOLTMETER | AMMETER => (
                net[p.first + if p.kind == VOLTMETER { 1 } else { 2 }],
                a,
                RESISTOR,
                [0, 0],
            ),
            NPN | PNP => {
                conducting.join(a, b);
                (net[p.first + 2], a, p.kind, [b, a])
            }
            VCVS => {
                let pair = [net[p.first + 2], net[p.first + 3]];
                for c in pair {
                    conducting.join(a, c);
                }
                (a, b, p.kind, pair)
            }
            _ => (a, b, p.kind, [0, 0]),
        };
        let branch = Branch {
            part: i,
            kind,
            ctrl,
            value: p.value,
            a,
            b,
        };
        if !branch.open() {
            conducting.join(a, b);
            if matches!(p.kind, SWITCH | INDUCTOR) || (p.kind == RESISTOR && p.value == 0.) {
                shorts.join(a, b);
            }
        }
        branches.push(branch);
    }

    let (island_id, num_islands) = conducting.labels();
    let mut islands: Vec<Island> = (0..num_islands).map(|_| Island::default()).collect();
    for (node, &i) in island_id.iter().enumerate() {
        islands[i].nodes.push(node);
    }
    for &b in &branches {
        if b.open() {
            continue;
        }
        let island = &mut islands[island_id[b.a]];
        if b.voltage_source() {
            island.sources += 1;
        }
        if b.kind == BATTERY {
            if shorts.root(b.a) == shorts.root(b.b) && b.value != 0. {
                issue(8, b.part, 0.);
                island.short = true;
                ok = false;
            }
        }
        island.branches.push(b);
    }
    let driven = |i: &Island| {
        i.branches
            .iter()
            .any(|b| matches!(b.kind, BATTERY | CURRENT | VCVS))
    };
    let powered = islands.iter().filter(|i| driven(i)).count();
    if powered == 0 {
        issue(9, 0, 0.);
        ok = false;
    }
    if powered > 1 {
        issue(10, 0, powered as f64);
    }
    let mut volts = vec![f64::NAN; count];
    let mut readings = vec![[f64::NAN; 2]; parts.len()];
    let mut local = vec![0; count];
    if let Some(g) = ground {
        volts[g] = 0.;
    }
    // Upper bound on the total work of nonlinear and disconnected systems.
    let mut budget = 80_000_000usize;
    for island in islands {
        if !driven(&island) || island.short {
            continue;
        }
        let source = island
            .branches
            .iter()
            .find(|b| b.kind == BATTERY)
            .or_else(|| {
                island
                    .branches
                    .iter()
                    .find(|b| matches!(b.kind, CURRENT | VCVS))
            })?;
        let reference = ground
            .filter(|g| island.nodes.contains(g))
            .unwrap_or(source.b);
        let nv = island.nodes.len() - 1;
        let n = nv + island.sources;
        if n > MAX_UNKNOWNS {
            issue(11, source.part, n as f64);
            ok = false;
            continue;
        }
        // The reference is mapped to n. It is elided from the system.
        local[reference] = n;
        for (k, &node) in island.nodes.iter().filter(|&&v| v != reference).enumerate() {
            local[node] = k;
        }
        match solve(&island.branches, &local, nv, n, &mut budget) {
            Ok(solution) => {
                for &node in &island.nodes {
                    volts[node] = solution[local[node]];
                }
                let mut j = nv;
                for b in &island.branches {
                    let v = volts[b.a] - volts[b.b];
                    let current = if b.voltage_source() {
                        j += 1;
                        solution[j - 1]
                    } else if b.kind == CURRENT {
                        b.value
                    } else if matches!(b.kind, NPN | PNP) {
                        b.bjt(v, volts[b.ctrl[0]] - volts[b.b]).1
                    } else {
                        let (g, offset) = b.linearize(v > b.value);
                        g * (v - offset)
                    };
                    readings[b.part] = [v, current];
                    if b.kind == LED && current > 0.020 {
                        issue(14, b.part, current);
                    }
                    if parts[b.part].kind == RESISTOR && v * current > 0.25 {
                        issue(15, b.part, v * current);
                    }
                }
            }
            Err(code) => {
                issue(code, source.part, n as f64);
                ok = false;
            }
        }
    }
    for b in branches.iter().filter(|b| b.open()) {
        if island_id[b.a] == island_id[b.b] && volts[b.a].is_finite() && volts[b.b].is_finite() {
            readings[b.part] = [volts[b.a] - volts[b.b], 0.];
        }
    }
    let mut output = vec![if ok { 1. } else { 0. }, count as f64];
    output.extend(net.into_iter().map(|n| n as f64));
    output.extend(volts);
    output.extend(readings.into_iter().flatten());
    output.extend(issues);
    Some(output)
}

fn solve(
    branches: &[Branch],
    local: &[usize],
    nv: usize,
    n: usize,
    budget: &mut usize,
) -> Result<Vec<f64>, u32> {
    let mut enabled = vec![0u8; branches.len()];
    for _ in 0..32 {
        *budget = budget.checked_sub(n * n * n).ok_or(16u32)?;
        let mut matrix = vec![vec![0.; n + 1]; n];
        let mut src = nv;
        for (i, branch) in branches.iter().enumerate() {
            let (a, b) = (local[branch.a], local[branch.b]);
            if branch.voltage_source() {
                if a < n {
                    matrix[a][src] += 1.;
                    matrix[src][a] += 1.;
                }
                if b < n {
                    matrix[b][src] -= 1.;
                    matrix[src][b] -= 1.;
                }
                if branch.kind == VCVS {
                    let [u, v] = branch.ctrl.map(|k| local[k]);
                    if u < n {
                        matrix[src][u] -= branch.value;
                    }
                    if v < n {
                        matrix[src][v] += branch.value;
                    }
                } else {
                    matrix[src][n] = branch.value;
                }
                src += 1;
            } else if branch.kind == CURRENT {
                if a < n {
                    matrix[a][n] -= branch.value;
                }
                if b < n {
                    matrix[b][n] += branch.value;
                }
            } else if matches!(branch.kind, NPN | PNP) {
                let base = local[branch.ctrl[0]];
                let mut stamp = |from: usize, ctrl: usize, g: f64, offset: f64| {
                    for (row, s) in [(from, 1.), (b, -1.)] {
                        if row < n {
                            if ctrl < n {
                                matrix[row][ctrl] += s * g;
                            }
                            if b < n {
                                matrix[row][b] -= s * g;
                            }
                            matrix[row][n] += s * g * offset * branch.sign();
                        }
                    }
                };
                stamp(base, base, BJT_LEAK, 0.);
                stamp(a, a, BJT_LEAK, 0.);
                if enabled[i] != 0 {
                    stamp(base, base, 0.01, 0.65);
                }
                match enabled[i] {
                    2 => stamp(a, a, 0.5, 0.15),
                    3 => stamp(a, base, branch.value / 100., 0.65),
                    _ => (),
                }
            } else if a != b {
                let (g, offset) = branch.linearize(enabled[i] != 0);
                if a < n {
                    matrix[a][a] += g;
                    matrix[a][n] += g * offset;
                }
                if b < n {
                    matrix[b][b] += g;
                    matrix[b][n] -= g * offset;
                }
                if a < n && b < n {
                    matrix[a][b] -= g;
                    matrix[b][a] -= g;
                }
            }
        }
        let x = eliminate(matrix).ok_or(12u32)?;
        let mut stable = true;
        for (i, branch) in branches.iter().enumerate() {
            if matches!(branch.kind, NPN | PNP) {
                let e = x[local[branch.b]];
                let state = branch
                    .bjt(x[local[branch.a]] - e, x[local[branch.ctrl[0]]] - e)
                    .0;
                // A forward-active trial can overshoot the saturation knee.
                let state = if enabled[i] == 3 && state == 1 {
                    2
                } else {
                    state
                };
                if state != enabled[i] {
                    enabled[i] = state;
                    stable = false;
                }
            } else if branch.nonlinear() {
                let dv = x[local[branch.a]] - x[local[branch.b]] - branch.value;
                if dv.abs() > 1e-10 && enabled[i] != (dv > 0.) as u8 {
                    enabled[i] = (dv > 0.) as u8;
                    stable = false;
                }
            }
        }
        if stable {
            return Ok(x);
        }
    }
    Err(13)
}

/// Partial pivoting, with a final reference value of zero.
fn eliminate(mut matrix: Vec<Vec<f64>>) -> Option<Vec<f64>> {
    let n = matrix.len();
    for k in 0..n {
        let mut best = k;
        for i in k + 1..n {
            if matrix[i][k].abs() > matrix[best][k].abs() {
                best = i;
            }
        }
        matrix.swap(k, best);
        let (top, bottom) = matrix.split_at_mut(k + 1);
        let pivot = &top[k];
        if pivot[k].abs() < 1e-15 {
            return None;
        }
        for row in bottom {
            if row[k] == 0. {
                continue;
            }
            let scale = row[k] / pivot[k];
            for j in k + 1..=n {
                row[j] -= scale * pivot[j];
            }
        }
    }
    let mut x = vec![0.; n + 1];
    for i in (0..n).rev() {
        let mut rhs = matrix[i][n];
        for j in i + 1..n {
            rhs -= matrix[i][j] * x[j];
        }
        x[i] = rhs / matrix[i][i];
        if !x[i].is_finite() {
            return None;
        }
    }
    Some(x)
}
