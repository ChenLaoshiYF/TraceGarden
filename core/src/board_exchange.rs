//! Targeted KiCad migration for an explicitly requested *copy*.
//! Unknown S-expressions, UUIDs, nets and paths survive byte-for-byte. This
//! module never changes a severity or an exclusion. A downstream DRC is
//! mandatory, especially after modifying a via diameter or a mask opening.
use std::cell::RefCell;

const CAP: usize = 16 * 1024 * 1024;
const MAX_EDITS: usize = 60000;
#[derive(Clone, Copy)]
struct Form<'a>(&'a str);

/// Tokenize one level only. Quoted RPAREN, escaped quotes and semicolons
/// inside a string are ordinary data. Reject unbalanced or excessive depth.
fn next_token<'a>(s: &mut &'a str) -> Option<&'a str> {
    let from = s.trim_start();
    if from.is_empty() {
        *s = from;
        return None;
    }
    let bytes = from.as_bytes();
    let mut depth = 0i32;
    let mut quote = false;
    let mut escaped = false;
    let mut i = 0;
    while i < bytes.len() {
        let b = bytes[i];
        if quote {
            if escaped {
                escaped = false
            } else if b == b'\\' {
                escaped = true
            } else if b == b'"' {
                quote = false
            }
        } else if depth == 0 && i > 0 && matches!(b, b'(' | b')' | b' ' | b'\r' | b'\n' | b'\t') {
            break;
        } else {
            match b {
                b'(' => {
                    depth += 1;
                    if depth > 96 {
                        return None;
                    }
                }
                b')' => {
                    depth -= 1;
                    if depth < 0 {
                        return None;
                    }
                    if depth == 0 {
                        i += 1;
                        break;
                    }
                }
                b'"' => quote = true,
                0 => return None,
                _ => (),
            }
        }
        i += 1
    }
    if depth != 0 || quote || i == 0 {
        return None;
    }
    *s = &from[i..];
    Some(&from[..i])
}
impl<'a> Form<'a> {
    fn contents(self) -> &'a str {
        &self.0[1..self.0.len() - 1]
    }
    fn fields(self) -> impl Iterator<Item = &'a str> {
        let mut s = self.contents();
        std::iter::from_fn(move || next_token(&mut s))
    }
    fn token(self, n: usize) -> &'a str {
        self.fields().nth(n).unwrap_or("").trim_matches('"')
    }
    fn tag(self) -> &'a str {
        self.token(0)
    }
    fn nodes(self) -> impl Iterator<Item = Self> {
        self.fields()
            .filter(|f| f.starts_with('(') && f.ends_with(')'))
            .map(Form)
    }
    fn child(self, k: &str) -> Option<Self> {
        self.nodes().find(|f| f.tag() == k)
    }
    fn value(self, k: &str) -> &'a str {
        self.child(k).map_or("", |f| f.token(1))
    }
    fn n(self, i: usize) -> Option<f64> {
        let x = self.token(i).parse::<f64>().ok()?;
        (x.abs() <= 1e6).then_some(x)
    }
    fn pair(self) -> Option<[f64; 2]> {
        Some([self.n(1)?, self.n(2)?])
    }
    fn xy(self, k: &str) -> Option<[f64; 2]> {
        self.child(k)?.pair()
    }
}
#[derive(Default)]
struct Changes {
    source: usize,
    edits: Vec<(usize, usize, String)>,
    counts: [usize; 10],
    bytes: usize,
}
impl Changes {
    fn put(&mut self, original: &str, new: String) -> Option<()> {
        let start = (original.as_ptr() as usize).checked_sub(self.source)?;
        self.bytes += new.len();
        if self.bytes > 2 * CAP || self.edits.len() >= MAX_EDITS {
            return None;
        }
        self.edits.push((start, start + original.len(), new));
        Some(())
    }
    fn insert(&mut self, node: Form, s: String) -> Option<()> {
        let end = node.0.len() - 1;
        self.put(&node.0[end..end], s)
    }
    fn finish(mut self, text: &str) -> Option<String> {
        self.edits.sort_by_key(|p| (p.0, p.1));
        let mut result = format!("{:?}\n", self.counts);
        let mut last = 0;
        for (start, end, replacement) in self.edits {
            result.push_str(text.get(last..start)?);
            result.push_str(&replacement);
            last = end;
        }
        result.push_str(text.get(last..)?);
        (result.len() <= 2 * CAP).then_some(result)
    }
}
fn near(a: f64, b: f64) -> bool {
    (a - b).abs() <= 0.000001
}
fn side_name(f: Form) -> &'static str {
    match f.value("layer") {
        "F.CrtYd" => "F",
        "B.CrtYd" => "B",
        _ => "",
    }
}

#[derive(Default)]
struct Bounds(Option<[f64; 4]>);
impl Bounds {
    fn add(&mut self, [x, y]: [f64; 2]) {
        self.0 = Some(if let Some([x0, y0, x1, y1]) = self.0 {
            [x0.min(x), y0.min(y), x1.max(x), y1.max(y)]
        } else {
            [x, y, x, y]
        });
    }
    fn arc(&mut self, f: Form) -> Option<()> {
        let [xa, ya] = f.xy("start")?;
        let [xm, ym] = f.xy("mid")?;
        let [xb, yb] = f.xy("end")?;
        let (u, v, s, t) = (xm - xa, ym - ya, xb - xa, yb - ya);
        let cross = u * t - v * s;
        if cross.abs() < 1e-12 {
            return None;
        }
        let x = xa + ((u * u + v * v) * t - (s * s + t * t) * v) / (2. * cross);
        let y = ya + ((s * s + t * t) * u - (u * u + v * v) * s) / (2. * cross);
        let r = (xa - x).hypot(ya - y);
        let a = (ya - y).atan2(xa - x);
        let dist = |angle: f64| ((angle - a) * cross.signum()).rem_euclid(std::f64::consts::TAU);
        let span = dist((yb - y).atan2(xb - x));
        for i in 0..4 {
            let theta = std::f64::consts::FRAC_PI_2 * (i as f64);
            if dist(theta) <= span + 1e-9 {
                self.add([x + theta.cos() * r, y + theta.sin() * r])
            }
        }
        self.add([xa, ya]);
        self.add([xm, ym]);
        self.add([xb, yb]);
        Some(())
    }
    fn graphics(&mut self, f: Form) {
        for k in ["start", "mid", "end", "center"] {
            if let Some(q) = f.xy(k) {
                self.add(q)
            }
        }
        if let (Some([x, y]), Some([a, b])) = (f.xy("center"), f.xy("end")) {
            let r = (x - a).hypot(y - b);
            self.add([x - r, y - r]);
            self.add([x + r, y + r])
        }
        if let Some(p) = f.child("pts") {
            for xy in p.nodes().filter_map(|q| q.pair()) {
                self.add(xy)
            }
        }
    }
    fn pad(&mut self, p: Form, deg: f64) {
        let (Some([x, y]), Some([w, h])) = (p.xy("at"), p.xy("size")) else {
            return;
        };
        let a = (deg - p.child("at").and_then(|q| q.n(3)).unwrap_or(0.)).to_radians();
        let (s, c) = a.sin_cos();
        let project = |u, v| [x + c * u - s * v, y + s * u + c * v];
        let [dx, dy] = p
            .child("drill")
            .and_then(|d| d.xy("offset"))
            .unwrap_or([0., 0.]);
        for i in [-0.5, 0.5] {
            for j in [-0.5, 0.5] {
                self.add(project(dx + w * i, dy + h * j))
            }
        }
        if let Some(prims) = p.child("primitives") {
            let mut b = Bounds::default();
            for part in prims.nodes() {
                b.graphics(part)
            }
            if let Some([u, v, m, n]) = b.0 {
                for i in [u, m] {
                    for j in [v, n] {
                        self.add(project(i, j))
                    }
                }
            }
        }
    }
}
fn outline(points: &mut Vec<[i64; 2]>, side: &str) -> Option<String> {
    // Monotone chain on integer micrometres. Each point is already expanded
    // by the placement allowance, rounded away from the source geometry.
    points.sort_unstable();
    points.dedup();
    fn append(stack: &mut Vec<[i64; 2]>, p: [i64; 2]) {
        while stack.len() >= 2 {
            let a = stack[stack.len() - 2];
            let b = stack[stack.len() - 1];
            if (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0 {
                break;
            }
            stack.pop();
        }
        stack.push(p)
    }
    let (mut lo, mut hi) = (vec![], vec![]);
    for &p in points.iter() {
        append(&mut lo, p)
    }
    for &p in points.iter().rev() {
        append(&mut hi, p)
    }
    lo.pop();
    hi.pop();
    lo.extend(hi);
    if lo.len() < 3 {
        return None;
    }
    let mut text = String::new();
    for (a, b) in lo.iter().zip(lo.iter().cycle().skip(1)) {
        let mm = |v: i64| v as f64 * 0.001;
        text.push_str(&format!("\n\t\t(fp_line (start {:.3} {:.3}) (end {:.3} {:.3}) (stroke (width 0.05) (type solid)) (layer \"{}.CrtYd\"))",
        mm(a[0]),mm(a[1]),mm(b[0]),mm(b[1]),side));
    }
    text.push_str("\n\t");
    Some(text)
}
fn hole_body(p: Form) -> bool {
    let n = p.token(1);
    (n.starts_with("MH_RND_") || n.to_ascii_uppercase().starts_with("MOUNTINGHOLE_"))
        && p.value("layer") == "F.Cu"
}
fn hole_radius(p: Form) -> Option<f64> {
    if !hole_body(p) {
        return None;
    }
    p.nodes()
        .filter(|f| {
            f.tag() == "fp_circle"
                && f.value("layer") == "F.Fab"
                && f.xy("center") == Some([0., 0.])
        })
        .filter_map(|f| f.xy("end"))
        .map(|[x, y]| x.hypot(y))
        .filter(|n| *n > 0.5 && *n < 30.)
        .max_by(f64::total_cmp)
}
fn associate_holes(root: Form, ch: &mut Changes) -> Option<()> {
    // KiCad can split a single EAGLE mechanical mounting hole into a dummy
    // drill and an empty ring. Attach the untouched circular NPTH to its
    // actual body only for a unique, exactly concentric, unreferenced pair.
    use std::collections::BTreeMap;
    let mut drill = BTreeMap::new();
    let mut bodies = BTreeMap::new();
    let mut excluded = std::collections::BTreeSet::new();
    for g in root
        .nodes()
        .filter(|f| matches!(f.tag(), "group" | "generated"))
    {
        if let Some(m) = g.child("members") {
            excluded.extend(m.fields().skip(1).map(|s| s.trim_matches('"')))
        }
    }
    for fp in root.nodes().filter(|f| f.tag() == "footprint") {
        if fp.value("locked") == "yes"
            || excluded.contains(fp.value("uuid"))
            || fp.child("path").is_some()
        {
            continue;
        }
        let Some([x, y]) = fp.xy("at") else { continue };
        let pos = (x.to_bits(), y.to_bits());
        if hole_body(fp) && fp.child("pad").is_none() {
            if let Some(r) = hole_radius(fp) {
                bodies.entry(pos).or_insert_with(Vec::new).push((fp, r))
            }
            continue;
        }
        let Some(id) = fp.token(1).strip_prefix("dummyfp") else {
            continue;
        };
        if id.is_empty()
            || !id.bytes().all(|c| c.is_ascii_digit())
            || !fp.nodes().any(|f| {
                f.tag() == "property"
                    && f.token(1) == "Reference"
                    && f.token(2) == format!("UNK_HOLE_{id}")
            })
            || fp.nodes().any(|f| {
                !matches!(
                    f.tag(),
                    "at" | "layer"
                        | "uuid"
                        | "property"
                        | "pad"
                        | "duplicate_pad_numbers_are_jumpers"
                        | "embedded_fonts"
                )
            })
            || fp.nodes().filter(|f| f.tag() == "pad").count() != 1
        {
            continue;
        }
        let pad = fp.child("pad")?;
        if pad.token(1) != ""
            || pad.token(2) != "np_thru_hole"
            || pad.token(3) != "circle"
            || pad.xy("at") != Some([0., 0.])
            || pad.child("net").is_some()
            || pad
                .child("drill")
                .is_some_and(|d| d.child("offset").is_some())
        {
            continue;
        }
        if let Some(d) = pad.child("drill").and_then(|t| t.n(1)) {
            if d > 0. && pad.xy("size") == Some([d, d]) {
                drill.entry(pos).or_insert_with(Vec::new).push((fp, pad, d))
            }
        }
    }
    for (key, d) in drill {
        let Some(b) = bodies.get(&key) else { continue };
        if d.len() != 1 || b.len() != 1 {
            continue;
        }
        let (fp, pad, dia) = d[0];
        let (body, r) = b[0];
        if r < dia * 0.5 || r > dia * 2.5 {
            continue;
        }
        ch.insert(body, format!("\n\t\t{}\n\t", pad.0))?;
        ch.put(fp.0, String::new())?;
        ch.counts[7] += 1;
    }
    Some(())
}
/// Sweep all body and pad boxes on both principal axes. Prefer the
/// smaller monotone enclosure. A gap or point contact forces a more
/// conservative convex outline. Dimensions here are micrometres.
fn compact(points: &[[i64; 2]], side: &str) -> Option<String> {
    let mut best: Option<(i64, Vec<[i64; 2]>)> = None;
    if points.len() > 4800 {
        return None;
    }
    for axis in [0, 1] {
        let mut xs: Vec<_> = points.iter().map(|p| p[axis]).collect();
        xs.sort_unstable();
        xs.dedup();
        let mut lower: Vec<[i64; 2]> = Vec::new();
        let mut upper: Vec<[i64; 2]> = Vec::new();
        let mut area = 0;
        let mut prev = None;
        for seg in xs.windows(2) {
            let (x, y) = (seg[0], seg[1]);
            let mut a = i64::MAX;
            let mut b = i64::MIN;
            for rect in points.chunks_exact(4) {
                if rect[0][axis] < y && rect[3][axis] > x {
                    a = a.min(rect[0][1 - axis]);
                    b = b.max(rect[3][1 - axis])
                }
            }
            if a >= b || prev.is_some_and(|(l, h): (i64, i64)| l >= b || h <= a) {
                area = 0;
                break;
            }
            prev = Some((a, b));
            area += (y - x) * (b - a);
            for (path, val) in [(&mut lower, a), (&mut upper, b)] {
                let pt = |u| if axis == 0 { [u, val] } else { [val, u] };
                if path.last().is_some_and(|p| p[1 - axis] == val) {
                    path.pop();
                } else {
                    path.push(pt(x));
                }
                path.push(pt(y));
            }
        }
        if area > 0
            && lower.len() + upper.len() <= 256
            && best.as_ref().is_none_or(|(old, _)| area < *old)
        {
            lower.extend(upper.into_iter().rev());
            best = Some((area, lower))
        }
    }
    let (_, path) = best?;
    let mut text = String::new();
    for (a, b) in path.iter().zip(path.iter().cycle().skip(1)) {
        let mm = |v: i64| v as f64 * 0.001;
        text.push_str(&format!("\n\t\t(fp_line (start {:.3} {:.3}) (end {:.3} {:.3}) (stroke (width 0.05) (type solid)) (layer \"{}.CrtYd\"))",
            mm(a[0]),mm(a[1]),mm(b[0]),mm(b[1]),side));
    }
    text.push_str("\n\t");
    Some(text)
}
fn simple_rect(lines: &[Form]) -> bool {
    if lines.len() != 4 {
        return false;
    }
    let mut vertices = std::collections::BTreeMap::new();
    for &f in lines {
        if f.tag() != "fp_line" || f.value("locked") == "yes" {
            return false;
        }
        let (Some([a, b]), Some([x, y])) = (f.xy("start"), f.xy("end")) else {
            return false;
        };
        if near(a, x) == near(b, y) {
            return false;
        }
        for [i, j] in [[a, b], [x, y]] {
            *vertices
                .entry(((i * 1e5).round() as i64, (j * 1e5).round() as i64))
                .or_insert(0) += 1;
        }
    }
    vertices.len() == 4 && vertices.values().all(|&n| n == 2)
}
fn envelope_for(
    fp: Form,
    objects: &[Form],
    side: &str,
    high_density: bool,
    marker: &[Form],
) -> Option<String> {
    if let Some(r) = hole_radius(fp) {
        return Some(format!("\n\t\t(fp_circle (center 0 0) (end {:.4} 0) (stroke (width 0.05) (type solid)) (fill no) (layer \"{}.CrtYd\"))\n\t",r+0.10,side));
    }
    let mut points = Vec::new();
    let mut physical = false;
    let deg = fp.child("at").and_then(|q| q.n(3)).unwrap_or(0.);
    let fab = if side == "F" { "F.Fab" } else { "B.Fab" };
    for &obj in objects {
        let mut bx = Bounds::default();
        let mut margin = 50.;
        if obj.tag() == "pad" {
            bx.pad(obj, deg)
        } else if obj.tag().starts_with("fp_")
            && (obj.value("layer") == fab || marker.iter().any(|m| m.0.as_ptr() == obj.0.as_ptr()))
        {
            if obj.tag() == "fp_arc" {
                bx.arc(obj)?
            }
            if obj.tag() == "fp_curve" {
                // Do not replace existing shapes using an endpoint-only estimate.
                return None;
            }
            bx.graphics(obj);
            let w = obj
                .child("stroke")
                .and_then(|z| z.child("width"))
                .and_then(|w| w.n(1))
                .unwrap_or(0.);
            if !(0.0..=10.).contains(&w) {
                return None;
            }
            margin += 500. * w;
            if let Some([x, y, u, v]) = bx.0 {
                if (u - x).max(v - y) > 0.71 {
                    physical = true
                }
            }
        }
        let Some([a, b, c, d]) = bx.0 else { continue };
        if [a, b, c, d].iter().any(|x| x.abs() > 500.) {
            return None;
        }
        // Outward on a 10 um grid. Order of the four corners is significant.
        let lo = |x: f64| ((x * 1000. - margin) / 10. + 1e-9).floor() as i64 * 10;
        let hi = |x: f64| ((x * 1000. + margin) / 10. - 1e-9).ceil() as i64 * 10;
        for x in [lo(a), hi(c)] {
            for y in [lo(b), hi(d)] {
                points.push([x, y])
            }
        }
    }
    if high_density {
        if !physical {
            return None;
        }
        compact(&points, side)
    } else {
        outline(&mut points, side)
    }
}
fn courtyard(fp: Form, objects: &[Form], side: &str, ch: &mut Changes, dense: bool) -> Option<()> {
    let yard: Vec<_> = objects
        .iter()
        .copied()
        .filter(|&f| side_name(f) == side && f.tag().starts_with("fp_"))
        .collect();

    let update_rectangle = |original: &[Form], ch: &mut Changes, marker: &[Form]| -> Option<()> {
        if dense
            && simple_rect(original)
            && fp.value("locked") != "yes"
            && objects.iter().any(|t| t.tag() == "pad")
        {
            if let Some(poly) = envelope_for(fp, objects, side, true, marker) {
                if original.iter().all(|f| poly.contains(f.0)) {
                    return Some(());
                }
                for f in original {
                    ch.put(
                        f.child("layer")?.fields().nth(1)?,
                        "\"Cmts.User\"".to_string(),
                    )?;
                }
                ch.insert(fp, poly)?;
                ch.counts[9] += 1;
            }
        }
        Some(())
    };
    let fab = if side == "F" { "F.Fab" } else { "B.Fab" };
    if yard.len() == 4 && simple_rect(&yard) {
        if !objects.iter().any(|f| {
            f.tag() == "fp_circle" && f.value("layer") == fab && f.xy("end") == Some([0.25, 0.])
        }) {
            update_rectangle(&yard, ch, &[])?;
        }
        return Some(());
    }
    if yard.len() < 3 {
        return Some(());
    }
    // Require the complete 0.7 mm cross AND a concentric 0.5 mm circle.
    // A lone circle/line can be a real mechanical feature and must survive.
    let width = |f: Form| {
        f.child("stroke")
            .and_then(|s| s.child("width"))
            .and_then(|q| q.n(1))
            .is_some_and(|n| near(n, 0.05))
    };
    let circles: Vec<_> = yard
        .iter()
        .copied()
        .filter(|&f| {
            if f.tag() != "fp_circle" || !width(f) || f.value("fill") != "no" {
                return false;
            }
            if let (Some([x, y]), Some([u, v])) = (f.xy("center"), f.xy("end")) {
                x.abs() < 0.025 && y.abs() < 0.025 && near((x - u).hypot(y - v), 0.25)
            } else {
                false
            }
        })
        .collect();
    if circles.len() != 1 {
        return Some(());
    }
    let center = circles[0].xy("center")?;
    let mut marker = vec![circles[0]];
    for axis in [0usize, 1] {
        let lines: Vec<_> = yard
            .iter()
            .copied()
            .filter(|&f| {
                if f.tag() != "fp_line" || !width(f) {
                    return false;
                }
                if let (Some(a), Some(b)) = (f.xy("start"), f.xy("end")) {
                    (0..2).all(|j| near((a[j] + b[j]) * 0.5, center[j]))
                        && near((a[axis] - b[axis]).abs(), 0.7)
                        && near(a[1 - axis], b[1 - axis])
                } else {
                    false
                }
            })
            .collect();
        if lines.len() != 1 {
            return Some(());
        }
        marker.push(lines[0])
    }
    if yard.len() == 3 {
        let poly = if dense {
            envelope_for(fp, objects, side, true, &marker)
        } else {
            None
        };
        if let Some(body) = poly.or_else(|| envelope_for(fp, objects, side, false, &marker)) {
            ch.insert(fp, body)?;
            ch.counts[1] += 1;
        } else {
            ch.counts[2] += 1;
            return Some(());
        }
    } else if yard.len() == 7 {
        let rest: Vec<_> = yard
            .iter()
            .copied()
            .filter(|f| !marker.iter().any(|m| m.0.as_ptr() == f.0.as_ptr()))
            .collect();
        update_rectangle(&rest, ch, &marker)?;
    }
    for f in marker {
        let layer = f.child("layer")?;
        ch.put(layer.fields().nth(1)?, format!("\"{fab}\""))?;
    }
    ch.counts[0] += 1;
    Some(())
}

fn has_layer(obj: Form, layer: &str) -> bool {
    obj.child("layers")
        .is_some_and(|l| l.fields().any(|s| s.trim_matches('"') == layer))
}

fn inside(point: [f64; 2], points: &[[f64; 2]]) -> bool {
    let [x, y] = point;
    let mut j = points.len() - 1;
    let mut yes = false;
    for (i, &[u, v]) in points.iter().enumerate() {
        let [a, b] = points[j];
        if (v > y) != (b > y) && x < (a - u) * (y - v) / (b - v) + u {
            yes = !yes
        }
        j = i
    }
    yes
}
fn split_rows(objects: &[Form], ch: &mut Changes, expansion: f64) -> Option<()> {
    // A true row aperture contains three or more distinct, collinear,
    // uniformly spaced *unmasked* SMD pins. Ignore paste windows, exposed
    // pads and cutouts. Do not change copper, paste, net names or pin IDs.
    let mut seen = std::collections::BTreeSet::new();
    let pads: Vec<_> = objects
        .iter()
        .copied()
        .filter(|f| f.tag() == "pad")
        .collect();
    if pads.len() > 1024 || pads.len().saturating_mul(objects.len()) > 2_000_000 {
        return Some(());
    }
    let mut budget = 3_000_000usize;
    for &f in objects {
        if f.tag() != "fp_poly" || f.value("fill") != "yes" {
            continue;
        }
        let mask = f.value("layer");
        let copper = match mask {
            "F.Mask" => "F.Cu",
            "B.Mask" => "B.Cu",
            _ => continue,
        };
        let Some(poly) = f.child("pts") else { continue };
        let pts: Vec<_> = poly.nodes().filter_map(|v| v.pair()).take(97).collect();
        if !(4..=96).contains(&pts.len()) {
            continue;
        }
        let Some(n) = budget.checked_sub(pts.len() * pads.len()) else {
            break;
        };
        budget = n;
        let mut map = std::collections::BTreeMap::new();
        let mut skip = false;
        for &p in &pads {
            let Some(xy) = p.xy("at") else { continue };
            if !inside(xy, &pts) {
                continue;
            }
            let id = p.token(1);
            if p.token(2) != "smd"
                || id.is_empty()
                || !has_layer(p, copper)
                || has_layer(p, mask)
                || has_layer(p, "*.Mask")
                || seen.contains(id)
            {
                skip = true;
                break;
            }
            let e = map.entry(id).or_insert((xy, p));
            if (0..2).any(|i| !near(e.0[i], xy[i])) || e.1.value("net") != p.value("net") {
                skip = true;
                break;
            }
            if p.token(3) == "custom" {
                e.1 = p
            }
        }
        if skip || map.len() < 3 {
            continue;
        }
        let mut row = map.values().copied().collect::<Vec<_>>();
        let axis = if row.iter().all(|(v, _)| near(v[0], row[0].0[0])) {
            1
        } else {
            0
        };
        row.sort_by(|a, b| a.0[axis].total_cmp(&b.0[axis]));
        let pitch = row[1].0[axis] - row[0].0[axis];
        if !(0.28..=2.54).contains(&pitch)
            || row.windows(2).any(|w| {
                !near(w[1].0[axis] - w[0].0[axis], pitch)
                    || !near(w[1].0[1 - axis], w[0].0[1 - axis])
            })
        {
            continue;
        }
        // Bound the new mask row to pins already completely contained across
        // the row. Require a surrounding ring of room on both ends.
        let mut bounds = Bounds::default();
        for &point in &pts {
            bounds.add(point)
        }
        let b = bounds.0?;
        if b[axis] > row[0].0[axis] - pitch * 0.25
            || b[axis + 2] < row.last()?.0[axis] + pitch * 0.25
            || b[3 - axis] - b[1 - axis] > 3.0
            || b[axis + 2] - b[axis] > pitch * (row.len() as f64 + 0.5)
        {
            continue;
        }
        for (_, p) in row {
            seen.insert(p.token(1));
            ch.insert(p.child("layers")?, format!(" \"{mask}\""))?;
            if let Some(m) = p.child("solder_mask_margin") {
                ch.put(m.fields().nth(1)?, format!("{expansion:.6}"))?;
            } else {
                ch.insert(p, format!(" (solder_mask_margin {expansion:.6})"))?;
            }
            ch.counts[6] += 1;
        }
        // Source copy retains the polygon. In the new board the polygon
        // is superseded by the pin-specific apertures above.
        ch.put(f.0, String::new())?;
        ch.counts[5] += 1;
    }
    Some(())
}
type Segment = ([f64; 2], [f64; 2]);
fn aligned(p: [f64; 2], (a, b): Segment, margin: f64) -> bool {
    let [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    let n = dx.hypot(dy);
    if n < 2. * margin {
        return false;
    }
    let [x, y] = [p[0] - a[0], p[1] - a[1]];
    let u = (x * dx + y * dy) / n;
    u >= margin && u <= n - margin && ((x * dy - y * dx) / n).abs() < 0.00001
}
fn castellated(fp: Form, objects: &[Form], edges: &[Segment], ch: &mut Changes) -> Option<()> {
    // Narrow conversion for paired header/castellation footprints: a long
    // offset plated land and one same-diameter outline drill per contact.
    // Never turn arbitrary tooling holes, slots, or unconnected pads into copper.
    if !fp.token(1).to_ascii_uppercase().contains("CASTELL")
        || fp.value("layer") != "F.Cu"
        || fp.value("locked") == "yes"
        || edges.is_empty()
        || edges.len() > 4096
    {
        return Some(());
    }
    let Some(at) = fp.child("at") else {
        return Some(());
    };
    let [x, y] = at.pair()?;
    let theta = at.n(3).unwrap_or(0.);
    let (s, c) = (-theta.to_radians()).sin_cos();
    let global = |[u, v]: [f64; 2]| [x + c * u - s * v, y + s * u + c * v];
    let all: Vec<_> = objects
        .iter()
        .copied()
        .filter(|p| p.tag() == "pad")
        .collect();
    if all.len() < 4 || all.len() > 256 {
        return Some(());
    }
    let holes: Vec<_> = all
        .iter()
        .copied()
        .filter(|p| {
            p.token(2) == "np_thru_hole"
                && p.token(3) == "circle"
                && p.token(1).is_empty()
                && p.child("net").is_none()
                && p.child("property").is_none()
                && p.value("locked") != "yes"
                && p.child("drill")
                    .is_some_and(|d| d.child("offset").is_none())
        })
        .collect();
    if holes.len() * 2 != all.len() {
        return Some(());
    }
    let mut proposals = vec![];
    let mut used = std::collections::BTreeSet::new();
    for &p in &all {
        if p.token(2) != "thru_hole"
            || p.token(3) != "oval"
            || p.token(1).is_empty()
            || p.value("net").is_empty()
            || p.value("net") == "0"
            || p.value("locked") == "yes"
            || p.child("padstack").is_some()
        {
            continue;
        }
        let [a, b] = p.xy("at")?;
        let [w, h] = p.xy("size")?;
        let drill = p.child("drill")?;
        let d = drill.n(1)?;
        let Some(offset) = drill.child("offset") else {
            continue;
        };
        let [u, v] = offset.pair()?;
        if !near(w, h * 2.) || !near(u, h / 2.) || !near(v, 0.) || h < d + 0.2 || d <= 0. {
            continue;
        }
        let (sin, cos) = (theta - p.child("at")?.n(3).unwrap_or(0.))
            .to_radians()
            .sin_cos();
        let matches: Vec<_> = holes
            .iter()
            .copied()
            .filter(|q| {
                let Some([m, n]) = q.xy("at") else {
                    return false;
                };
                let (i, j) = (m - a, n - b);
                let dist = i * cos + j * sin;
                (i * sin - j * cos).abs() < 1e-6
                    && dist > d
                    && dist <= h - 0.1
                    && q.child("drill")
                        .and_then(|d| d.n(1))
                        .is_some_and(|r| near(r, d))
                    && edges
                        .iter()
                        .any(|&edge| aligned(global([m, n]), edge, h * 0.5))
            })
            .collect();
        if matches.len() != 1 || !used.insert(matches[0].0.as_ptr()) {
            return Some(());
        }
        proposals.push((p, matches[0], offset, h));
    }
    if proposals.len() != holes.len() {
        return Some(());
    }
    for (p, hole, offset, h) in proposals {
        // Replace the protruding oval with two overlapping plated circles.
        // Both drills retain their original coordinates and diameters.
        let circle = format!("(size {h:.6} {h:.6})");
        ch.put(p.fields().nth(3)?, "circle".into())?;
        ch.put(p.child("size")?.0, circle.clone())?;
        ch.put(offset.0, String::new())?;
        ch.put(hole.fields().nth(1)?, p.fields().nth(1)?.to_string())?;
        ch.put(hole.fields().nth(2)?, "thru_hole".into())?;
        ch.put(hole.child("size")?.0, circle)?;
        ch.insert(
            hole,
            format!(" (property pad_prop_castellated) {}", p.child("net")?.0),
        )?;
        ch.counts[8] += 1;
    }
    Some(())
}
fn process(text: &str, flags: u32, annulus: f64, expansion: f64) -> Option<String> {
    if text.len() > CAP
        || text.contains('\0')
        || flags > 127
        || !(0.0..=1.0).contains(&annulus)
        || !(0.0..=0.25).contains(&expansion)
    {
        return None;
    }
    let mut s = text.trim_start_matches('\u{feff}');
    let root = Form(next_token(&mut s)?);
    if !s.trim().is_empty()
        || !root.0.starts_with('(')
        || !root.0.ends_with(')')
        || root.tag() != "kicad_pcb"
        || !matches!(
            root.value("version").parse::<u32>().ok(),
            Some(20200000..=20991231)
        )
    {
        return None;
    }
    let mut ch = Changes {
        source: text.as_ptr() as usize,
        ..Default::default()
    };
    if flags & 16 != 0 {
        associate_holes(root, &mut ch)?
    }
    let mut edges = Vec::new();
    if flags & 32 != 0 {
        for l in root
            .nodes()
            .filter(|p| p.tag() == "gr_line" && p.value("layer") == "Edge.Cuts")
        {
            edges.push((l.xy("start")?, l.xy("end")?));
            if edges.len() > 4096 {
                break;
            }
        }
    }
    for object in root.nodes() {
        match object.tag() {
            "footprint" => {
                let parts = object.nodes().collect::<Vec<_>>();
                if parts.len() > 50000 {
                    return None;
                }
                if flags & 1 != 0 {
                    courtyard(object, &parts, "F", &mut ch, flags & 64 != 0)?;
                    courtyard(object, &parts, "B", &mut ch, flags & 64 != 0)?;
                }
                if flags & 32 != 0 {
                    castellated(object, &parts, &edges, &mut ch)?
                }
                if flags & 4 != 0 {
                    for &pad in &parts {
                        if pad.tag() != "pad"
                            || pad.token(2) != "smd"
                            || (!has_layer(pad, "F.Mask") && !has_layer(pad, "B.Mask"))
                        {
                            continue;
                        }
                        if let Some(m) = pad.child("solder_mask_margin") {
                            if m.n(1)? > expansion + 1e-6 {
                                ch.put(m.fields().nth(1)?, format!("{expansion:.6}"))?;
                                ch.counts[4] += 1
                            }
                        }
                    }
                }
                if flags & 8 != 0 {
                    split_rows(&parts, &mut ch, expansion)?
                }
            }
            "via" if flags & 2 != 0 => {
                if object.child("padstack").is_some()
                    || object.value("locked") == "yes"
                    || matches!(object.token(1), "blind" | "micro" | "buried")
                {
                    continue;
                }
                let (Some(d), Some(size)) = (object.child("drill"), object.child("size")) else {
                    continue;
                };
                let min = d.n(1)? + 2. * annulus;
                if d.n(1)? > 0. && size.n(1)? > 0. && size.n(1)? + 1e-6 < min {
                    ch.put(size.fields().nth(1)?, format!("{min:.6}"))?;
                    ch.counts[3] += 1;
                }
            }
            _ => (),
        }
    }
    ch.finish(text)
}

thread_local! {
    static FILE:RefCell<Vec<u8>>=const{RefCell::new(Vec::new())};
}
#[no_mangle]
pub extern "C" fn pcb_prepare(n: usize) -> *mut u8 {
    if n == 0 || n > CAP {
        return std::ptr::null_mut();
    }
    FILE.with(|b| {
        let mut b = b.borrow_mut();
        b.clear();
        b.resize(n, 0);
        b.as_mut_ptr()
    })
}
#[no_mangle]
pub extern "C" fn pcb_convert(flags: u32, min_annulus: f64, expansion: f64) -> usize {
    FILE.with(|b| {
        let mut b = b.borrow_mut();
        *b = std::str::from_utf8(&b)
            .ok()
            .and_then(|s| process(s, flags, min_annulus, expansion))
            .map(String::into_bytes)
            .unwrap_or_default();
        b.len()
    })
}
#[no_mangle]
pub extern "C" fn pcb_result() -> *const u8 {
    FILE.with(|b| b.borrow().as_ptr())
}

#[cfg(test)]
mod tests {
    use super::*;
    const TEST: &str = r#"(kicad_pcb (version 20260206)
      (footprint "X (test) \"" (layer "F.Cu") (at 0 0)
        (fp_line (start 0 0.35) (end 0 -0.35) (stroke (width 0.05)) (layer "F.CrtYd"))
        (fp_line (start -0.35 0) (end 0.35 0) (stroke (width 0.05)) (layer "F.CrtYd"))
        (fp_circle (center 0 0) (end 0.25 0) (stroke (width 0.05)) (fill no) (layer "F.CrtYd"))
        (pad "1" smd rect (at 1 1) (size 1 2) (layers "F.Cu" "F.Mask") (solder_mask_margin 0.09)))
      (via (at 0 0) (size 0.4) (drill 0.3) (net "A"))
      (via (locked yes) (size 0.4) (drill 0.3)))"#;
    #[test]
    fn exact_marker_and_escaped_name() {
        let out = process(TEST, 7, 0.1, 0.03).unwrap();
        assert!(out.starts_with("[1, 1, 0, 1, 1, 0, 0, 0, 0, 0]"));
        let text = out.split_once('\n').unwrap().1;
        assert!(text.contains("(fp_line (start -0.430 ") && text.contains("1.550 2.050"));
        assert_eq!(text.matches("F.Fab").count(), 3);
        assert!(text.contains("(size 0.500000)"));
        assert!(text.contains("(locked yes) (size 0.4)"));
        assert!(text.contains("(solder_mask_margin 0.030000)"));
        assert_eq!(
            text,
            process(text, 7, 0.1, 0.03)
                .unwrap()
                .split_once('\n')
                .unwrap()
                .1
        )
    }
    #[test]
    fn incomplete_cross_and_invalid_geometry() {
        let t = TEST.replace("(end 0.25 0)", "(end 0.3 0)");
        assert_eq!(
            process(&t, 1, 0., 0.).unwrap().split_once('\n').unwrap().1,
            t
        );
        for input in [
            "",
            "()",
            "a",
            "(kicad_pcb",
            "(kicad_pcb (version 20240101)) trailing",
            "(kicad_pcb (version 20240101) (foo \"x))",
        ] {
            assert!(process(input, 1, 0., 0.).is_none());
        }
        assert!(process(TEST, 1, f64::NAN, 0.).is_none());
        assert!(process(TEST, 128, 0., 0.).is_none());
    }
    #[test]
    fn gang_opening_becomes_three_windows_with_original_paste() {
        let input = r#"(kicad_pcb (version 20240101) (footprint "F"
         (fp_poly (pts (xy -0.2 -0.5) (xy 1.2 -0.5) (xy 1.2 0.5) (xy -0.2 0.5)) (fill yes) (layer "F.Mask"))
         (fp_poly (pts (xy 1 2)) (fill yes) (layer "F.Paste"))
         (pad "1" smd rect (at 0 0) (size 0.2 0.8) (layers "F.Cu"))
         (pad "2" smd rect (at 0.5 0) (size 0.2 0.8) (layers "F.Cu"))
         (pad "3" smd rect (at 1 0) (size 0.2 0.8) (layers "F.Cu"))))"#;
        let out = process(input, 8, 0., 0.025).unwrap();
        assert_eq!(out.matches("F.Mask").count(), 3);
        assert_eq!(out.matches("F.Paste").count(), 1);
        assert_eq!(out.matches("solder_mask_margin").count(), 3);
        let odd = input.replace("0.5 0)", "0.4 0)");
        assert_eq!(
            process(&odd, 8, 0., 0.025)
                .unwrap()
                .split_once('\n')
                .unwrap()
                .1,
            odd
        );
    }
    #[test]
    fn only_unique_concentric_generated_drill_is_associated() {
        let source = r#"(kicad_pcb (version 20260206)
          (footprint "dummyfp0" (layer "F.Cu") (at 3 4)
            (property "Reference" "UNK_HOLE_0") (pad "" np_thru_hole circle
            (at 0 0) (size 2.2 2.2) (drill 2.2) (layers "*.Cu" "*.Mask")))
          (footprint "MH_RND_A" (layer "F.Cu") (at 3 4 90)
            (fp_circle (center 0 0) (end 2.25 0) (layer "F.Fab"))))"#;
        let out = process(source, 16, 0., 0.).unwrap();
        assert_eq!(out.matches("(drill 2.2)").count(), 1);
        assert!(!out.contains("dummyfp0"));
        for text in [
            source.replace("3 4 90", "3 4.01 90"),
            source.replace("UNK_HOLE_0", "H1"),
            source.replace("np_thru_hole", "thru_hole"),
        ] {
            assert_eq!(
                process(&text, 16, 0., 0.)
                    .unwrap()
                    .split_once('\n')
                    .unwrap()
                    .1,
                text
            )
        }
    }
    #[test]
    fn castellation_needs_declared_footprint_and_board_edge() {
        let sample = r#"(kicad_pcb (version 20260206)
          (gr_line (start -5 2) (end 5 2) (layer "Edge.Cuts"))
          (footprint "2PIN-CASTELL" (at 0 1) (layer "F.Cu")
            (pad "1" thru_hole oval (at -1 0 270) (size 2.8 1.4) (drill 0.8 (offset 0.7 0)) (net "A"))
            (pad "2" thru_hole oval (at 1 0 270) (size 2.8 1.4) (drill 0.8 (offset 0.7 0)) (net "B"))
            (pad "" np_thru_hole circle (at -1 1) (size 0.8 0.8) (drill 0.8))
            (pad "" np_thru_hole circle (at 1 1) (size 0.8 0.8) (drill 0.8))))"#;
        let out = process(sample, 32, 0., 0.).unwrap();
        assert_eq!(out.matches("pad_prop_castellated").count(), 2);
        assert_eq!(out.matches("(net \"A\")").count(), 2);
        assert_eq!(out.matches("(drill 0.8").count(), 4);
        for t in [
            sample.replace("CASTELL", "MOUNT"),
            sample.replace("at -1 1", "at -1 0.95"),
            sample.replace("Edge.Cuts", "F.SilkS"),
        ] {
            assert_eq!(
                process(&t, 32, 0., 0.).unwrap().split_once('\n').unwrap().1,
                t
            )
        }
    }
    #[test]
    fn round_probe_is_not_a_rectangle_and_keeps_its_outer_circle() {
        let probe=TEST.replace("(pad \"1\"", "(fp_circle (center 0 0) (end 0.9 0) (stroke (width 0.05)) (fill no) (layer \"F.CrtYd\"))\n (pad \"1\"");
        let r = process(&probe, 65, 0., 0.).unwrap();
        assert_eq!(r.matches("F.Fab").count(), 3);
        assert_eq!(r.matches("F.CrtYd").count(), 1);
        assert!(r.contains("(end 0.9 0)"));
        assert!(!r.contains("Cmts.User"));
    }
    #[test]
    fn arc_extent_is_between_vertices_and_contour_covers_corners() {
        let mut b = Bounds::default();
        b.arc(Form("(fp_arc (start 1 0) (mid 0.6 0.8) (end -1 0))"))
            .unwrap();
        let m = b.0.unwrap();
        assert!(near(m[0], -1.) && near(m[1], 0.) && near(m[2], 1.) && near(m[3], 1.));
        let boxes = [
            [0, 0],
            [0, 2000],
            [1000, 0],
            [1000, 2000],
            [900, 500],
            [900, 1000],
            [2000, 500],
            [2000, 1000],
        ];
        let p = compact(&boxes, "F").unwrap();
        assert!(p.contains("2.000 1.000") && p.contains("1.000 2.000"));
    }
}
