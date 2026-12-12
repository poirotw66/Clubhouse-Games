// A short, hand-authored campaign. Layouts and arrivals repeat on retry.
// Free play retains its own procedural waves, AI and endless score.
const ExpeditionRules = (() => {
  const stages = [
    {
      key: 'ashen', seed: 25, boss: 'giant', position: [12, 62],
      waves: [
        [['skel', 8], ['rat', 8]],
        [['rat', 9], ['slime', 4], ['skel', 7]],
        [['skel', 6], ['giant', 1], ['rat', 9], ['slime', 3]],
      ],
      objective: '結算時擁有至少兩種塔',
      bonus: g => new Set(g.towers.map(t => t.kind)).size >= 2,
    },
    {
      key: 'frost', seed: 37, boss: 'jotun', position: [32, 34],
      waves: [
        [['wolf', 6], ['skel', 6], ['wolf', 6]],
        [['bat', 6], ['wolf', 7], ['knight', 4]],
        [['wolf', 6], ['jotun', 1], ['knight', 5], ['bat', 6]],
      ],
      objective: '全程同時擁有不超過五座塔',
      bonus: g => g.expedition.peak <= 5,
    },
    {
      key: 'fen', seed: 52, boss: 'queen', position: [49, 68],
      waves: [
        [['slime', 5], ['spider', 8], ['toad', 4]],
        [['wisp', 8], ['toad', 5], ['spider', 9]],
        [['spider', 5], ['queen', 1], ['slime', 6], ['wisp', 7]],
      ],
      objective: '全程不出售任何塔',
      bonus: g => !g.expedition.sold,
    },
    {
      key: 'ember', seed: 63, boss: 'colossus', position: [70, 33],
      waves: [
        [['ghoul', 6], ['knight', 4], ['bat', 8]],
        [['gargoyle', 4], ['ghoul', 6], ['golem', 2]],
        [['knight', 4], ['colossus', 1], ['gargoyle', 5], ['ghoul', 8]],
      ],
      objective: '結算時擁有兩座滿級塔',
      bonus: g => g.towers.filter(t => t.lvl === 2).length >= 2,
    },
    {
      key: 'dunes', seed: 78, boss: 'king', position: [89, 58],
      waves: [
        [['scarab', 14], ['mummy', 3], ['scarab', 9]],
        [['bat', 9], ['mummy', 5], ['drummer', 1], ['scarab', 12]],
        [['mummy', 4], ['king', 1], ['drummer', 1], ['scarab', 16], ['bat', 8]],
      ],
      objective: '全程保有 20 點生命',
      bonus: g => g.lives === g.maxLives,
    },
  ];
  function arrivals(index, round) {
    const queue = [];
    let t = .5;
    for (const [type, count] of stages[index].waves[round]) {
      for (let i = 0; i < count; i++) {
        // The boss arrives two rounds earlier than in free play.
        const boss = type === stages[index].boss;
        const hpMul = boss ? .51 + index * .07 : .86 + index * .055 + round * .1;
        queue.push({ type, t, hpMul });
        t += .52;
      }
      t += 1.3;
    }
    return queue;
  }
  function grade(g) {
    if (!g.bossDown || g.lives <= 0) return [false, false, false];
    return [true, g.lives >= 16, stages[g.expedition.index].bonus(g)];
  }
  function read(raw) {
    let saved;
    try { saved = JSON.parse(raw); } catch { return stages.map(() => 0); }
    return stages.map((_, i) => {
      const n = Array.isArray(saved) && saved[i];
      return Number.isInteger(n) && n >= 0 && n <= 3 ? n : 0;
    });
  }
  return { stages, arrivals, grade, read };
})();
