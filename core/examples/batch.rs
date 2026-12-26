//! Offline numerical bridge. One operation per line: task then numeric fields.
//! stdout is one JSON array per input line, or null if the request is invalid.
//! Reuses the native solver without requiring a window or a JS runtime.
use std::io::{self, BufRead, BufReader, Read, Write};

fn solve(input: &str) -> Option<Vec<f64>> {
    let mut words = input.split_ascii_whitespace();
    let task = words.next()?.parse::<u32>().ok()?;
    let mut data = Vec::new();
    for w in words {
        let v = w.parse::<f64>().ok()?;
        if !v.is_finite() || data.len() == 360_001 {
            return None;
        }
        data.push(v);
    }
    let out = trace_engine::compute(task, &data)?;
    out.iter().all(|v| v.is_finite()).then_some(out)
}

fn main() -> io::Result<()> {
    let mut input = BufReader::new(io::stdin().lock());
    let mut out = io::BufWriter::new(io::stdout().lock());
    let mut line = String::new();
    const LIMIT: usize = 16 * 1024 * 1024;
    loop {
        line.clear();
        let len = input.by_ref().take(LIMIT as u64).read_line(&mut line)?;
        if len == 0 {
            break;
        }
        if len == LIMIT && !line.ends_with('\n') {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "oversized request",
            ));
        }
        match solve(&line) {
            Some(values) => writeln!(out, "{values:?}")?,
            None => writeln!(out, "null")?,
        }
        out.flush()?;
    }
    Ok(())
}
