//! Weighted disjoint sets with path halving. Net numbers follow pin insertion order.
pub(crate) struct Union {
    parent: Vec<usize>,
    size: Vec<usize>,
}

impl Union {
    pub fn new(n: usize) -> Self {
        Self {
            parent: (0..n).collect(),
            size: vec![1; n],
        }
    }

    pub fn root(&mut self, mut i: usize) -> usize {
        while self.parent[i] != i {
            self.parent[i] = self.parent[self.parent[i]];
            i = self.parent[i];
        }
        i
    }

    pub fn join(&mut self, a: usize, b: usize) -> bool {
        let (mut u, mut v) = (self.root(a), self.root(b));
        if u == v {
            return false;
        }
        if self.size[u] < self.size[v] {
            std::mem::swap(&mut u, &mut v);
        }
        self.parent[v] = u;
        self.size[u] += self.size[v];
        true
    }

    pub fn labels(&mut self) -> (Vec<usize>, usize) {
        let mut ids = vec![usize::MAX; self.parent.len()];
        let mut count = 0;
        let labels = (0..ids.len())
            .map(|pin| {
                let root = self.root(pin);
                if ids[root] == usize::MAX {
                    ids[root] = count;
                    count += 1;
                }
                ids[root]
            })
            .collect();
        (labels, count)
    }
}
