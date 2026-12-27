// 게임 데이터: 원소, 레시피, 몬스터, 반응표, 지도
// 반응식은 실제 화학이고, 피해량과 배율은 게임 설정이다.

const ELEMENTS = {
  H:  { no: 1,  name: '수소',     hands: 1, cap: 8, base: 6 },
  C:  { no: 6,  name: '탄소',     hands: 4, cap: 0, base: 0 },
  O:  { no: 8,  name: '산소',     hands: 2, cap: 8, base: 5 },
  Na: { no: 11, name: '나트륨',   hands: 1, cap: 4, base: 2 },
  Cl: { no: 17, name: '염소',     hands: 1, cap: 4, base: 2 },
  Ca: { no: 20, name: '칼슘',     hands: 2, cap: 4, base: 2 },
  Br: { no: 35, name: '브로민',   hands: 1, cap: 4, base: 2 },
};
const BAG_ORDER = ['H', 'O', 'Na', 'Cl', 'Ca', 'Br'];

const RECIPES = {
  h2o:   { name: '물',            formula: 'H₂O',      atoms: { H: 2, O: 1 },        power: 8,  fx: 'water', desc: '산소가 두 손으로 수소 둘을 잡은 굽은 분자예요.' },
  o2:    { name: '산소 불꽃',     formula: 'O₂',       atoms: { O: 2 },              power: 10, fx: 'fire',  desc: '산소끼리 두 손을 다 맞잡은 이중 결합. 플라스크 불씨와 만나면 연소 공격이 돼요.' },
  naoh:  { name: '수산화 나트륨', formula: 'NaOH',     atoms: { Na: 1, O: 1, H: 1 }, power: 10, fx: 'base',  desc: '강한 염기. 산을 중화해요.' },
  caoh2: { name: '수산화 칼슘',   formula: 'Ca(OH)₂',  atoms: { Ca: 1, O: 2, H: 2 }, power: 11, fx: 'base',  desc: '물에 녹이면 석회수. 이산화 탄소를 만나면 뿌옇게 흐려져요.' },
  hcl:   { name: '염화 수소',     formula: 'HCl',      atoms: { H: 1, Cl: 1 },       power: 10, fx: 'acid',  desc: '물에 녹으면 강한 산인 염산이 돼요.' },
  br2:   { name: '브로민',        formula: 'Br₂',      atoms: { Br: 2 },             power: 10, fx: 'brom',  desc: '적갈색 액체. 탄소 이중 결합에 달라붙어요.' },
};

const ITEMS = {
  yeast: { name: '효모', desc: '당을 먹고 에탄올과 이산화 탄소를 만드는 미생물.', power: 12 },
  candy: { name: '포도당 사탕', desc: '체력을 20 회복해요.', heal: 20 },
};

const MONSTERS = {
  methane:   { name: '메테인',      formula: 'CH₄',         hp: 30, atk: 5, xp: 12, move: '몰래 다가와 몸통 박치기!',    trait: '투명: 색도 냄새도 없어서 첫 공격은 빗맞아요.' },
  co2:       { name: '이산화 탄소', formula: 'CO₂',         hp: 36, atk: 5, xp: 13, move: '차가운 숨을 내뿜었다!',       trait: '소화: 불 공격을 꺼 버려요.' },
  ethanol:   { name: '에탄올',      formula: 'C₂H₅OH',      hp: 38, atk: 6, xp: 14, move: '알코올 냄새를 확 끼얹었다!',  trait: '휘발: 체력이 낮으면 증발해서 도망가요.' },
  acetic:    { name: '아세트산',    formula: 'CH₃COOH',     hp: 40, atk: 5, xp: 15, move: '시큼한 산을 튀겼다!',         trait: '산성 몸: 맞을수록 방어가 약해져요.' },
  ethylene:  { name: '에틸렌',      formula: 'C₂H₄',        hp: 40, atk: 5, xp: 15, move: '숙성 가스를 퍼뜨렸다!',       trait: '숙성: 턴이 지날수록 강해져요.' },
  glucose:   { name: '포도당',      formula: 'C₆H₁₂O₆',     hp: 50, atk: 6, xp: 18, move: '끈적하게 달라붙었다!',        trait: '에너지 저장: 매 턴 회복해요.' },
  cellulose: { name: '셀룰로스',    formula: '(C₆H₁₀O₅)ₙ',  hp: 140, atk: 9, xp: 60, move: '긴 사슬을 휘둘렀다!',         trait: '사슬 재생: 산이나 불로 끊지 않으면 다시 이어져요.', boss: true },
};
const REGION_KINDS = Object.keys(MONSTERS);

// REACT[몬스터][공격] = [배율, 설명, 반응식]
const NO_BASE = '염기와는 거의 반응하지 않아요.';
const REACT = {
  methane: {
    o2: [2, '메테인이 활활 타요!', 'CH₄ + 2O₂ → CO₂ + 2H₂O'],
    h2o: [0.5, '메테인은 물과 거의 섞이지 않아요.'],
    naoh: [0.5, NO_BASE], caoh2: [0.5, NO_BASE],
    hcl: [0.5, '산과도 거의 반응하지 않아요.'],
    br2: [0.5, '빛이 없으면 브로민과 거의 반응하지 않아요.'],
  },
  ethanol: {
    o2: [2, '에탄올은 불이 잘 붙어요!', 'C₂H₅OH + 3O₂ → 2CO₂ + 3H₂O'],
    h2o: [0.5, '에탄올은 물과 아주 잘 섞여서 묽어질 뿐이에요.'],
    naoh: [0.7, NO_BASE], caoh2: [0.7, NO_BASE],
    hcl: [0.7, '이 조건에서는 반응이 느려요.'],
    br2: [0.7, '이중 결합이 없어서 달라붙을 곳이 없어요.'],
    yeast: [0.3, '효모는 진한 에탄올 속에서 살 수 없어요.'],
  },
  acetic: {
    naoh: [2, '산과 염기가 만나 중화됐어요!', 'CH₃COOH + NaOH → CH₃COONa + H₂O'],
    caoh2: [2, '산과 염기가 만나 중화됐어요!', '2CH₃COOH + Ca(OH)₂ → (CH₃COO)₂Ca + 2H₂O'],
    h2o: [0.7, '물에 녹아 묽은 식초처럼 됐어요.'],
    o2: [1, '타기는 하지만 에탄올만큼 쉽게 붙지는 않아요.'],
    hcl: [0.5, '산끼리는 중화되지 않아요.'],
    br2: [0.7, '이중 결합에 붙으려 했지만 C=C가 아니라 C=O예요.'],
  },
  co2: {
    o2: [0, '이산화 탄소는 더 타지 않아서 불이 꺼졌어요!'],
    caoh2: [2, '하얀 앙금으로 굳었어요!', 'CO₂ + Ca(OH)₂ → CaCO₃↓ + H₂O'],
    naoh: [1.5, '염기가 이산화 탄소를 흡수했어요!', 'CO₂ + 2NaOH → Na₂CO₃ + H₂O'],
    h2o: [1, '조금 녹아서 탄산이 됐어요.', 'CO₂ + H₂O ⇌ H₂CO₃'],
    hcl: [0.5, '산과는 반응하지 않아요.'],
    br2: [0.5, '브로민이 달라붙을 C=C가 없어요.'],
  },
  ethylene: {
    br2: [2, '이중 결합이 열리며 브로민이 달라붙었어요! 적갈색이 사라져요.', 'C₂H₄ + Br₂ → C₂H₄Br₂'],
    hcl: [1.5, '이중 결합에 염화 수소가 끼어들었어요!', 'C₂H₄ + HCl → C₂H₅Cl'],
    o2: [1.5, '에틸렌도 잘 타요!', 'C₂H₄ + 3O₂ → 2CO₂ + 2H₂O'],
    h2o: [0.7, '산 촉매가 없으면 물과 거의 반응하지 않아요.'],
    naoh: [0.5, NO_BASE], caoh2: [0.5, NO_BASE],
  },
  glucose: {
    yeast: [2.5, '효모가 포도당을 발효시켰어요!', 'C₆H₁₂O₆ → 2C₂H₅OH + 2CO₂'],
    o2: [1.5, '포도당이 타면서 에너지를 내놓아요!', 'C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O'],
    h2o: [1, '포도당은 물에 잘 녹아요.'],
    naoh: [0.7, '눈에 띄는 변화가 없어요.'], caoh2: [0.7, '눈에 띄는 변화가 없어요.'],
    hcl: [0.7, '포도당은 이미 가장 작은 당이라 더 잘리지 않아요.'],
    br2: [1, '브로민이 포도당을 천천히 산화시켜요.'],
  },
  cellulose: {
    hcl: [2, '산이 사슬을 끊어 포도당 조각이 떨어졌어요! 실제로는 가열도 필요해요.', '(C₆H₁₀O₅)ₙ + nH₂O → nC₆H₁₂O₆'],
    o2: [1.7, '종이처럼 불이 붙었어요!', 'C₆H₁₀O₅ + 6O₂ → 6CO₂ + 5H₂O'],
    h2o: [0.4, '셀룰로스는 물에 녹지 않아요. 젖기만 했어요.'],
    naoh: [0.7, '섬유가 부풀기만 하고 끊어지지 않아요.'], caoh2: [0.5, '사슬이 끊어지지 않아요.'],
    br2: [0.5, '브로민이 달라붙을 C=C가 없어요.'],
    yeast: [0.3, '효모는 셀룰로스를 바로 먹지 못해요. 먼저 포도당으로 잘라야 해요.'],
  },
};
const YEAST_DEFAULT = [0.3, '효모가 먹을 당이 없어요.'];

// 지도: T 나무, w 물, r 바위, = 길, : 꽃, . 풀
// S 시작, F 실험대, G 봉인, 숫자 원소 결정, 소문자 몬스터, B 보스, n 쪽지
const MAP = [
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
  'T..n.TTT..3..TT....:TTTT...TTT',
  'T.S..=....a..T..y.....TT.4..TT',
  'T..F.=.......=....:...T..:...T',
  'TT...====..===.TT..=======...T',
  'TTT..:.=...=..TTTT.=...T.:.e.T',
  'T...TT.=====...TT..=...TT....T',
  'T.m.TT...=.....r...=....TTTTTT',
  'T......:.=...n.....=.:.....TTT',
  'TT...r...=....www..=........TT',
  'TTT......=...wwwww.=..r..g...T',
  'T..:..c..=...wwwww.=........:T',
  'T........====.www..=....TT...T',
  'T.1..TT.....=......=...TTTT.2T',
  'T...TTTT..:.=========...TT...T',
  'TTTTTTTTT......m..=..:.....TTT',
  'TTTTTTTTTTTTT.....=.....TTTTTT',
  'TTTTTTTTTTTTTTTTTTGTTTTTTTTTTT',
  'TTTTTTTTTTTTTTT.......TTTTTTTT',
  'TTTTTTTTTTTTTTT...B...TTTTTTTT',
  'TTTTTTTTTTTTTTT.......TTTTTTTT',
  'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
];
const MAP_MONSTERS = { m: 'methane', c: 'co2', e: 'ethanol', a: 'acetic', y: 'ethylene', g: 'glucose', B: 'cellulose' };
const MAP_CRYSTALS = { 1: 'Na', 2: 'Ca', 3: 'Cl', 4: 'Br' };
const CRYSTAL_RECIPE = { Na: 'naoh', Ca: 'caoh2', Cl: 'hcl', Br: 'br2' };
const NOTES = [
  '쪽지: “원자마다 잡을 수 있는 손의 수가 달라요. 수소는 1개, 산소는 2개. 남는 손이 없어야 분자가 완성돼요.”',
  '쪽지: “숲의 주인은 기다란 사슬이에요. 물에는 끄떡없지만, 산과 불에는 끊어져요.”',
];
const GATE_NEED = 4;

if (typeof module !== 'undefined') {
  module.exports = { ELEMENTS, BAG_ORDER, RECIPES, ITEMS, MONSTERS, REGION_KINDS, REACT, YEAST_DEFAULT, MAP, MAP_MONSTERS, MAP_CRYSTALS, CRYSTAL_RECIPE, NOTES, GATE_NEED };
}
