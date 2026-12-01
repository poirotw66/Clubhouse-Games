import { DECK } from '../constants';
import type { Card } from '../types';
import { calculateFinalRoundPoints, calculateYaku } from './gameLogic';

interface PracticePosition {
  playerHand: Card[];
  field: Card[];
  playerCaptured: Card[];
  botCaptured: Card[];
  botHandCount: number;
  deckCount: number;
}

type CardZone = 'playerHand' | 'field' | 'playerCaptured' | 'botCaptured';

export function practiceCards(ids: string): Card[] {
  return ids.split(' ').map(id => {
    const card = DECK.find(entry => entry.id === id);
    if (!card) throw new Error(`未知的花牌：${id}`);
    return card;
  });
}

function position(zones: Record<CardZone, string>, botHandCount: number, deckCount: number): PracticePosition {
  return {
    playerHand: practiceCards(zones.playerHand),
    field: practiceCards(zones.field),
    playerCaptured: practiceCards(zones.playerCaptured),
    botCaptured: practiceCards(zones.botCaptured),
    botHandCount,
    deckCount,
  };
}

interface PracticeReview {
  evidence: string;
  reward: string;
  risk: string;
  takePoints: string;
  continue: string;
}

interface PracticeRound extends PracticePosition {
  id: 'open' | 'blocked' | 'transfer';
  review: PracticeReview;
}

export function practiceScore(captured: Card[], opponentCalledKoiKoi = false) {
  const { yaku, totalPoints } = calculateYaku(captured);
  const { finalPoints } = calculateFinalRoundPoints(totalPoints, Number(opponentCalledKoiKoi));
  return { yaku, totalPoints, finalPoints };
}

const open = position({
  playerHand: '6-2 5-3 4-1',
  field: '6-1 10-4 2-2 7-2',
  playerCaptured: '12-4 12-3 11-1 11-4 10-3 10-1 2-4 2-1 7-1 7-4 12-1 12-2 4-4 4-3 8-4 8-1',
  botCaptured: '5-2 5-1 1-1 1-4 9-3 9-2',
}, 4, 15);

const blocked = position({
  playerHand: '8-2 2-4 8-1',
  field: '1-3 1-2',
  playerCaptured: '7-4 7-1 10-1 10-3 5-3 5-4 12-3 12-2 9-1 9-3 11-2 11-4 12-4 12-1',
  botCaptured: '9-2 9-4 11-1 11-3 6-1 6-3 3-3 3-2 7-2 7-3',
}, 4, 15);

const transfer = position({
  playerHand: '3-4 4-4',
  field: '11-2 3-1',
  playerCaptured: '4-3 4-2 7-4 7-3 10-3 10-2 11-4 11-3 2-2 2-1 12-3 12-1 8-3 8-1 9-3 9-1',
  botCaptured: '3-2 3-3 8-4 8-2 1-4 1-2 5-4 5-1 6-4 6-1 10-1 10-4',
}, 3, 13);

const openGain = practiceScore([...open.playerCaptured, ...practiceCards('6-2 6-1')]);
const blockedThreat = practiceScore([...blocked.botCaptured, ...practiceCards('1-2')], true);
const transferGain = practiceScore([...transfer.playerCaptured, ...practiceCards('3-4 3-1')]);
const transferThreat = practiceScore([...transfer.botCaptured, ...practiceCards('11-2')], true);

export const PRACTICE_ROUNDS: readonly [PracticeRound, PracticeRound, PracticeRound] = [
  {
    id: 'open',
    ...open,
    review: {
      evidence: '你已取到七月的萩與豬、十月的紅葉與鹿。六月的牡丹與蝶在場上，你手裡有同月的青短。',
      reward: `若蝴蝶留到你的下一手，六月青短能配走它，組成豬鹿蝶。加上原有的菓子，這組牌值 ${openGain.totalPoints} 役分，收手可得 ${openGain.finalPoints} 分。`,
      risk: '喊來來後，對手先行動。他們可能先拿走牡丹與蝶，或先成役收手。從公開的取牌區看，對手還只有兩張短冊、一張種牌和兩張粕牌。',
      takePoints: '先拿下菓子的 1 分，可避免對手先動的風險，也會放掉眼前可見的豬鹿蝶路線。',
      continue: '有理由繼續，因為你已握著能配蝶的六月牌。能否取到，仍要看對手這一手後場上剩什麼。',
    },
  },
  {
    id: 'blocked',
    ...blocked,
    review: {
      evidence: '你仍已取到萩與豬、紅葉與鹿，但牡丹與蝶在對手的取牌區。數一數對手的短冊，再看場上的一月赤短。',
      reward: '還能找其他加分路線。例如你已取到菊與盃，手裡也有芒與月，但場上沒有八月牌可以直接配對。',
      risk: `三張豬鹿蝶必須由你自己取到，蝴蝶已不能追回。對手已取四張短冊，若拿走場上的一月赤短便湊成第五張。即使只成短冊，對手在你喊過來來後收手也可得 ${blockedThreat.finalPoints} 分，你這局得 0 分。`,
      takePoints: '和上一局一樣先拿 1 分，這次則避開公開可見的短冊威脅，原本的豬鹿蝶路線也已被截斷。',
      continue: '如果繼續，理由應來自另一條加分路線，例如月見酒。場上缺八月搭檔，而對手先有機會取短冊。',
    },
  },
  {
    id: 'transfer',
    ...transfer,
    review: {
      evidence: '場上的三月櫻與幕可和你手裡的櫻配對。你已取到菊與盃、芒與月和桐與鳳凰。另一張場牌柳與燕是種牌，對手已取四張種牌。',
      reward: `若櫻與幕留到你的下一手，配走它就能新成花見酒、三光和菓子。連同原有的月見酒共 ${transferGain.totalPoints} 役分，七文翻倍後可結算 ${transferGain.finalPoints} 分。`,
      risk: `對手先行動。若對手取到柳與燕並只靠第五張種牌成役，收手可得 ${transferThreat.finalPoints} 分（你喊過來來，所以翻倍），你這局拿不到月見酒的分數。對手也可能先取走櫻與幕。`,
      takePoints: '現在可確定拿到 5 分。若你看重即時得分，對手已接近成役是合理的收手依據。',
      continue: '公開牌同時支持加分與失分的可能。若你願意承擔對手先動的風險，櫻與幕有足夠大的潛在回報。',
    },
  },
];
