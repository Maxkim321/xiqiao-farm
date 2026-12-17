// ---------------------------------------------------------------------------
// 扑克牌 / 骰子 / 百家乐 的纯概率逻辑（无 DOM 依赖，可单测与数值模拟）
// 21 点与押庄闲每次抽牌独立（等价于无穷多副牌，概率与 8 副牌几乎一致）
// ---------------------------------------------------------------------------
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS = ['♠', '♥', '♣', '♦'];

/** 抽一张牌：A,2..10,J,Q,K + 花色 */
export function drawPlayingCard(rng = Math.random) {
  const ri = Math.min(12, Math.max(0, Math.floor(rng() * 13)));
  const si = Math.min(3, Math.max(0, Math.floor(rng() * 4)));
  return { rank: RANKS[ri], suit: SUITS[si], ri, si, red: si === 1 || si === 3 };
}

export function bjCardValue(card) {
  const r = card.rank;
  if (r === 'A') return 1;
  if (r === '10' || r === 'J' || r === 'Q' || r === 'K') return 10;
  return Number(r) || 0;
}

/** 21 点手牌：A 自动按 1 或 11 最优计算；返回 total / soft / bust / blackjack */
export function bjHand(cards = []) {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += bjCardValue(c); // A 先按 1 算
    if (c.rank === 'A') aces += 1;
  }
  // 若有一张 A 能升为 11 而不爆牌，就升一张（soft hand）
  let soft = false;
  if (aces > 0 && total + 10 <= 21) {
    total += 10;
    soft = true;
  }
  return {
    total,
    soft,
    bust: total > 21,
    blackjack: cards.length === 2 && total === 21,
  };
}

/** 百家乐点数：A=1，2–9 按面值，10/J/Q/K=0；个位数 */
export function baccaratCardPoint(card) {
  const r = card.rank;
  if (r === 'A') return 1;
  if (r === '10' || r === 'J' || r === 'Q' || r === 'K') return 0;
  return Number(r) || 0;
}

export function baccaratPoint(cards = []) {
  let sum = 0;
  for (const c of cards) sum += baccaratCardPoint(c);
  return sum % 10;
}

/**
 * 发一局百家乐（标准 8 副牌第三张牌规则，按无穷副牌独立抽取模拟）
 * 返回 { player, banker, pTotal, bTotal, result: 'player'|'banker'|'tie' }
 */
export function playBaccaratRound(rng = Math.random) {
  const player = [drawPlayingCard(rng), drawPlayingCard(rng)];
  const banker = [drawPlayingCard(rng), drawPlayingCard(rng)];
  let p = baccaratPoint(player);
  let b = baccaratPoint(banker);
  if (p < 8 && b < 8) {
    let thirdVal = null;
    if (p <= 5) {
      const third = drawPlayingCard(rng);
      player.push(third);
      thirdVal = baccaratCardPoint(third);
      p = baccaratPoint(player);
    }
    const bankerDraws = () => {
      banker.push(drawPlayingCard(rng));
      b = baccaratPoint(banker);
    };
    if (thirdVal === null) {
      // 闲家 6–7 停牌：庄家 0–5 补牌
      if (b <= 5) bankerDraws();
    } else if (b <= 2) {
      bankerDraws();
    } else if (b === 3) {
      if (thirdVal !== 8) bankerDraws();
    } else if (b === 4) {
      if (thirdVal >= 2 && thirdVal <= 7) bankerDraws();
    } else if (b === 5) {
      if (thirdVal >= 4 && thirdVal <= 7) bankerDraws();
    } else if (b === 6) {
      if (thirdVal === 6 || thirdVal === 7) bankerDraws();
    }
    // b === 7 停牌
  }
  const result = p > b ? 'player' : b > p ? 'banker' : 'tie';
  return { player, banker, pTotal: p, bTotal: b, result };
}

/** 骰宝：三颗骰子在某个投注区的输赢规则 */
export function sicboWin(dice, zone) {
  const [a, b, c] = dice;
  const sum = a + b + c;
  const triple = a === b && b === c;
  switch (zone) {
    case 'small': return !triple && sum >= 4 && sum <= 10;
    case 'big': return !triple && sum >= 11 && sum <= 17;
    case 'odd': return !triple && sum % 2 === 1;
    case 'even': return !triple && sum % 2 === 0;
    case 'triple': return triple;
    default: return false;
  }
}
