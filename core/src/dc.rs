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
// Extended packet, task 20. Electrical channels share the original CAD
// terminals; no synthetic wires or source pins enter the connectivity graph.
const DEVICE: usize = 19;
const CONNECTOR: usize = 20;
const REGULATOR: usize = 21;
const AMPLIFIER: usize = 22;
const RATIO: usize = 23;
const SENSOR: usize = 24;
const NMOS: usize = 25;
const PMOS: usize = 26;
const PHOTO_SINK: usize = 27;
const UNKNOWN: usize = 0;
const MAX_PINS: usize = 32768;
mod sparse;
const MAX_UNKNOWNS: usize = 8192;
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
    rail: usize,
}

impl Branch {
    fn controlled(&self) -> bool {
        matches!(self.kind, REGULATOR | AMPLIFIER | RATIO | SENSOR)
    }

    // Finite output impedance. A source draws current from its supply, a
    // sinking amplifier returns it to the low rail. No ideal hidden supply.
    fn output_g(self) -> f64 {
        match self.kind {
            REGULATOR => 5.,
            AMPLIFIER => 1. / 50.,
            _ => 1. / 100.,
        }
    }
    fn headroom(self) -> f64 {
        match self.kind {
            REGULATOR => 2.,
            AMPLIFIER => 1.5,
            _ => 0.,
        }
    }
    // Region bits: 0 low, 1 linear, 2 high, 3 off. Bit 2: sourcing.
    fn drive(self, out: f64, supply: f64, diff: f64) -> (u8, f64) {
        let limit = (supply - self.headroom()).max(0.);
        if limit <= 0. {
            return (3, 0.);
        }
        let set = match self.kind {
            AMPLIFIER => self.value * diff,
            RATIO => self.value * supply,
            _ => self.value,
        };
        let target = set.clamp(0., limit);
        let i = (out - target) * self.output_g();
        if self.kind == REGULATOR && i > 1e-10 {
            return (3, 0.);
        }
        let region = if set <= 0. {
            0
        } else if set >= limit {
            2
        } else {
            1
        };
        (
            region | if i < -1e-10 { 4 } else { 0 },
            if self.kind == REGULATOR { i.min(0.) } else { i },
        )
    }

    // Piecewise DC transconductance and a finite on resistance.
    // An optical receiver is driven by a bounded isolated photocurrent,
    // never by a galvanic wire to its emitter LED.
    fn limited(&self) -> bool {
        matches!(self.kind, NMOS | PMOS | PHOTO_SINK)
    }
    fn limits(&self, vds: f64, vgs: f64) -> (u8, f64) {
        let (demand, limit) = if self.kind == PHOTO_SINK {
            (self.value, (vds - 0.1).max(0.) * 0.5)
        } else {
            (
                ((self.sign() * vgs - self.value) * 0.2).max(0.),
                (self.sign() * vds).max(0.) * 10.,
            )
        };
        let mode = if demand <= 0. {
            0
        } else if limit <= 0. {
            1
        } else if limit < demand {
            2
        } else {
            3
        };
        (mode, self.sign() * demand.min(limit) + G_REVERSE * vds)
    }
    fn sign(&self) -> f64 {
        if matches!(self.kind, PNP | PMOS) {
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
    packet(input, false)
}
pub(crate) fn analyze_devices(input: &mut Input) -> Option<Vec<f64>> {
    packet(input, true)
}
fn packet(input: &mut Input, extended: bool) -> Option<Vec<f64>> {
    let part_count = input.index(4096)?;
    let wires = input.index(16384)?;
    let mut parts = Vec::with_capacity(part_count);
    let mut total = 0;
    for _ in 0..part_count {
        let kind = input.index(if extended { CONNECTOR } else { SCOPE })?;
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
        if matches!(p.kind, DEVICE | CONNECTOR) {
            if p.count == 0 {
                return None;
            }
            continue;
        }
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
                OHMMETER => p.value == 1.,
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
                    rail: 0,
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
            rail: 0,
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

    if extended {
        let channels = input.index(8192)?;
        let mut covered = vec![false; part_count];
        // (owner, kind, +, -, control+, control-, supply+, parameter).
        // All five terminal offsets are local to owner. Never allow a
        // malformed device to stamp outside its own physical package.
        for _ in 0..channels {
            let owner = input.index(part_count.checked_sub(1)?)?;
            let p = parts.get(owner)?;
            if p.kind != DEVICE {
                return None;
            }
            let kind = input.index(PHOTO_SINK)?;
            let mut terminal = || Some(net[p.first + input.index(p.count - 1)?]);
            let a = terminal()?;
            let b = terminal()?;
            let ctrl = [terminal()?, terminal()?];
            let rail = terminal()?;
            let value = input.number()?;
            let valid = match kind {
                RESISTOR => (0.001..=1e12).contains(&value),
                DIODE | LED | REGULATOR | SENSOR => (0.0..=100.).contains(&value),
                RATIO | PHOTO_SINK => (0.0..=1.0).contains(&value),
                NMOS | PMOS => (0.0..=50.0).contains(&value),
                AMPLIFIER => (1.0..=1e7).contains(&value),
                NPN | PNP => (0.1..=1e5).contains(&value),
                SWITCH => value == 0. || value == 1.,
                CAPACITOR => value >= 0. && value.is_finite(),
                _ => false,
            };
            if !valid {
                return None;
            }
            let branch = Branch {
                part: parts.len(),
                kind,
                a,
                b,
                value,
                ctrl,
                rail,
            };
            if !branch.open() {
                conducting.join(a, b);
                if matches!(kind, NPN | PNP | NMOS | PMOS) {
                    conducting.join(b, ctrl[0]);
                }
                if branch.controlled() {
                    conducting.join(b, rail);
                }
                if kind == AMPLIFIER {
                    for c in ctrl {
                        conducting.join(b, c);
                    }
                }
                if kind == SWITCH {
                    shorts.join(a, b);
                }
            }
            branches.push(branch);
            parts.push(Part {
                kind,
                value,
                first: 0,
                count: 0,
                tap: 0.,
            });
            covered[owner] = true;
        }
        if input.0.len() != 0
            || parts[..part_count]
                .iter()
                .enumerate()
                .any(|(i, p)| p.kind == DEVICE && !covered[i])
        {
            return None;
        }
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
    // The measurement source is local. An unrelated isolated circuit can be
    // live while a resistance is measured elsewhere. Forbid any other drive
    // on this particular island and suppress all its potentially false data.
    for island in &mut islands {
        let sources = island
            .branches
            .iter()
            .filter(|b| matches!(b.kind, BATTERY | CURRENT | VCVS))
            .count();
        if sources > 1 {
            for branch in &island.branches {
                if parts[branch.part].kind == OHMMETER {
                    issue(3, branch.part, sources as f64);
                    island.short = true;
                    ok = false;
                }
            }
        }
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
                    } else if b.limited() {
                        let vgs = if b.kind == PHOTO_SINK {
                            0.
                        } else {
                            volts[b.ctrl[0]] - volts[b.b]
                        };
                        b.limits(v, vgs).1
                    } else if b.controlled() {
                        b.drive(
                            v,
                            volts[b.rail] - volts[b.b],
                            volts[b.ctrl[0]] - volts[b.ctrl[1]],
                        )
                        .1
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

fn stamp<R: std::ops::IndexMut<usize, Output = f64>>(
    matrix: &mut [R],
    branches: &[Branch],
    local: &[usize],
    nv: usize,
    n: usize,
    enabled: &[u8],
) {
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
        } else if branch.limited() {
            let photo = branch.kind == PHOTO_SINK;
            let (node, g, offset) = match enabled[i] {
                2 if photo => (a, 0.5, -0.05),
                2 => (a, 10., 0.),
                3 if photo => (a, 0., branch.value),
                3 => (
                    local[branch.ctrl[0]],
                    0.2,
                    -0.2 * branch.value * branch.sign(),
                ),
                _ => (a, 0., 0.),
            };
            for (row, sign) in [(a, 1.), (b, -1.)] {
                if row == n {
                    continue;
                }
                if a < n {
                    matrix[row][a] += sign * G_REVERSE;
                }
                if node < n {
                    matrix[row][node] += sign * g;
                }
                if b < n {
                    matrix[row][b] -= sign * (g + G_REVERSE);
                }
                matrix[row][n] -= sign * offset;
            }
        } else if branch.controlled() {
            let supply = local[branch.rail];
            let state = enabled[i];
            let region = state & 3;
            if region == 3 {
                continue;
            }
            let ret = if state & 4 != 0 { supply } else { b };
            let [u, v] = branch.ctrl.map(|k| local[k]);
            let g = branch.output_g();
            // Iout = g * (Vout - Vlow - target).
            for (row, sgn) in [(a, 1.), (ret, -1.)] {
                if row == n {
                    continue;
                }
                let k = g * sgn;
                if a < n {
                    matrix[row][a] += k;
                }
                if b < n {
                    matrix[row][b] -= k;
                }
                if region == 2 || (region == 1 && branch.kind == RATIO) {
                    let gain = if region == 2 { 1. } else { branch.value };
                    if supply < n {
                        matrix[row][supply] -= k * gain;
                    }
                    if b < n {
                        matrix[row][b] += k * gain;
                    }
                    if region == 2 {
                        matrix[row][n] -= k * branch.headroom();
                    }
                } else if region == 1 && branch.kind == AMPLIFIER {
                    if u < n {
                        matrix[row][u] -= k * branch.value;
                    }
                    if v < n {
                        matrix[row][v] += k * branch.value;
                    }
                } else if region == 1 {
                    matrix[row][n] += k * branch.value;
                }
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
}

fn solve(
    branches: &[Branch],
    local: &[usize],
    nv: usize,
    n: usize,
    budget: &mut usize,
) -> Result<Vec<f64>, u32> {
    let mut enabled = vec![0u8; branches.len()];
    for (i, b) in branches.iter().enumerate() {
        if b.controlled() {
            enabled[i] = 5;
        }
    }
    for _ in 0..32 {
        let x = if n > 96 {
            let mut matrix = vec![sparse::Row::default(); n];
            stamp(&mut matrix, branches, local, nv, n, &enabled);
            sparse::solve(matrix, budget)?
        } else {
            *budget = budget.checked_sub(n * n * n).ok_or(16u32)?;
            let mut matrix = vec![vec![0.; n + 1]; n];
            stamp(&mut matrix, branches, local, nv, n, &enabled);
            eliminate(matrix).ok_or(12u32)?
        };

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
            } else if branch.limited() {
                let lo = x[local[branch.b]];
                let vgs = if branch.kind == PHOTO_SINK {
                    0.
                } else {
                    x[local[branch.ctrl[0]]] - lo
                };
                let (mut state, _) = branch.limits(x[local[branch.a]] - lo, vgs);
                // Try the finite on resistance first. A full transconductance
                // trial may pull the drain far below the source, spuriously
                // activating its body diode and creating a three-state cycle.
                if (enabled[i] == 0 && state == 3) || (enabled[i] == 3 && state == 1) {
                    state = 2;
                }
                if enabled[i] != state {
                    enabled[i] = state;
                    stable = false;
                }
            } else if branch.controlled() {
                let lo = x[local[branch.b]];
                let (state, _) = branch.drive(
                    x[local[branch.a]] - lo,
                    x[local[branch.rail]] - lo,
                    x[local[branch.ctrl[0]]] - x[local[branch.ctrl[1]]],
                );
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

#[cfg(test)]
mod package_tests {
    use super::*;
    fn fixture(kind: usize, value: f64, volts: f64, load: f64) -> Vec<f64> {
        // B1 +,−; R1 out,−; U1 supply,low,out
        vec![
            3.,
            4.,
            1.,
            2.,
            volts,
            2.,
            2.,
            load,
            19.,
            3.,
            0.,
            0.,
            4.,
            1.,
            5.,
            2.,
            6.,
            3.,
            5.,
            2.,
            2.,
            2.,
            0.,
            1.,
            0.,
            0.,
            0.,
            10000.,
            2.,
            kind as f64,
            2.,
            1.,
            0.,
            1.,
            0.,
            value,
        ]
    }
    fn close(x: f64, reference: f64) {
        assert!((x - reference).abs() < 1e-8, "{x} vs {reference}");
    }
    #[test]
    fn fet_switch_with_body_diode_and_series_load() {
        for s in [1., -1.] {
            for gate in [0., 2.001, 5.] {
                let mut packet = vec![
                    4.,
                    5.,
                    1.,
                    2.,
                    s * 5.,
                    1.,
                    2.,
                    s * gate,
                    2.,
                    2.,
                    1000.,
                    19.,
                    3.,
                    0.,
                    0.,
                    4.,
                    1.,
                    3.,
                    2.,
                    6.,
                    5.,
                    7.,
                    1.,
                    8.,
                    3.,
                    3.,
                    2.,
                    0.,
                    2.,
                    0.,
                    0.,
                    0.,
                    1e10,
                    3.,
                    4.,
                    2.,
                    1.,
                    0.,
                    0.,
                    0.,
                    0.7,
                    3.,
                    25.,
                    1.,
                    2.,
                    0.,
                    0.,
                    0.,
                    2.,
                ];
                if s < 0. {
                    let n = packet.len();
                    packet.swap(n - 14, n - 13);
                    packet[n - 7] = PMOS as f64;
                }
                let r = crate::compute(20, &packet).unwrap();
                assert_eq!(r[0], 1.);
                let offset = 2 + 9 + r[1] as usize;
                close(
                    r[offset + 5],
                    s * f64::min(5. / 1000.1, 0.2 * (gate - 2.).max(0.)),
                );
            }
        }
    }
    #[test]
    fn isolated_receiver_and_gate_limits() {
        let mut t = Branch {
            part: 0,
            kind: NMOS,
            a: 1,
            b: 2,
            ctrl: [3, 0],
            rail: 0,
            value: 2.,
        };
        close(t.limits(3., 1.).1, 0.);
        close(t.limits(3., 2.2).1, 0.04);
        close(t.limits(0.001, 5.).1, 0.01);
        t.kind = PMOS;
        close(t.limits(-3., -2.2).1, -0.04);
        close(t.limits(-0.001, -5.).1, -0.01);
        t.kind = PHOTO_SINK;
        t.value = 0.01;
        close(t.limits(2., 0.).1, 0.01);
        close(t.limits(0.11, 0.).1, 0.005);
        close(t.limits(-1., 0.).1, 0.);
    }
    #[test]
    fn regulator_output_and_supply_draw() {
        for (supply, target) in [(9., 5.), (5.7, 3.7), (1., 0.), (-2., 0.)] {
            let data = fixture(REGULATOR, 5., supply, 1000.);
            let r = crate::compute(20, &data).unwrap();
            assert_eq!(r[0], 1.);
            assert_eq!(r[1], 3.);
            let i = 2 + 7 + 3;
            close(r[i + 2], target * 1000. / 1000.2);
            close(r[i + 1], -supply / 10000. - r[i + 3]);
            close(r[i + 9], -r[i + 3]);
        }
    }
    #[test]
    fn sensor_outputs_track_actual_supply() {
        for (supply, kind, parameter, target) in [
            (3.3, RATIO, 0.5, 1.65),
            (5., SENSOR, 0.25, 0.25),
            (0.1, SENSOR, 0.25, 0.1),
            (0., RATIO, 0.4, 0.),
        ] {
            let r = crate::compute(20, &fixture(kind, parameter, supply, 9900.)).unwrap();
            assert_eq!(r[0], 1.);
            close(r[14], target * 0.99);
            close(r[13], -supply / 10000. - r[15]);
        }
    }
    #[test]
    fn closed_loop_buffer_reaches_headroom() {
        for (input, ideal) in [(1.25, 1.25), (5., 3.5), (-0.1, 0.)] {
            let packet = [
                4., 6., 1., 2., 5., 2., 2., 10000., 19., 4., 0., 1., 2., input, 0., 4., 1., 5., 2.,
                6., 3., 5., 8., 7., 9., 5., 2., 2., 2., 0., 1., 0., 0., 0., 10000., 2., 22., 2.,
                1., 3., 2., 0., 100000.,
            ];
            let r = crate::compute(20, &packet).unwrap();
            assert_eq!(r[0], 1.);
            let v = r[2 + 10 + 4 + 2];
            if ideal == 1.25 {
                close(v, ideal / (1. + 1.005 / 100000.));
            } else {
                close(v, ideal / 1.005);
            }
        }
    }
    #[test]
    fn package_packet_checks_owner_and_local_pins() {
        let packet = fixture(REGULATOR, 5., 9., 1000.);
        assert!(crate::compute(1, &packet).is_none());
        for end in 0..packet.len() {
            assert!(crate::compute(20, &packet[..end]).is_none());
        }
        for (back, bad) in [
            (8, 1.),
            (8, 3.),
            (7, 1.),
            (7, 0.),
            (6, 3.),
            (5, 3.1),
            (4, 4.),
            (3, 5.),
            (2, -1.),
            (1, f64::NAN),
        ] {
            let mut trial = packet.clone();
            trial[packet.len() - back] = bad;
            assert!(crate::compute(20, &trial).is_none());
        }
        let mut extra = packet.clone();
        extra.push(0.);
        assert!(crate::compute(20, &extra).is_none());
        let mut uncovered = packet[..20].to_vec();
        uncovered[19] = 0.;
        assert!(crate::compute(20, &uncovered).is_none());
    }
    #[test]
    fn no_energy_from_the_analog_model_itself() {
        let mut data = fixture(REGULATOR, 5., 9., 1000.);
        data[2] = 2.;
        let r = crate::compute(20, &data).unwrap();
        assert_eq!(r[0], 0.);
        assert_eq!(&r[r.len() - 3..], &[9., 0., 0.]);
    }
}
