// 多分支对话：每个节点含文本 + 2~4 个选项；选项按条件出现，并产生好感/声望/金钱/情报等后续
// 条件/效果上下文：{ rep, cash, day, rapport:{npcId:0-100}, flags:Set, inv:[itemId] }
import { CATALOG } from './catalog.js';

const rand = (a) => a[Math.floor(Math.random() * a.length)];

export const DIALOGUE = {
  /* ---------- 何伯：老牌藏家，讲"物"也讲"人" ---------- */
  laohe: {
    start: [
      { text: '年轻人，又来了。我这儿没什么好货，只有些旧东西。', opts: [
        { t: '旧东西才值钱。您这面墙，我每次来都看不够。', to: 'praise', rap: 4 },
        { t: '何伯，我听说最近有人在扫 1:18 的老全开，是真的吗？', to: 'intel', cond: s => s.rep >= 300 },
        { t: '（开门见山）您那台 R34 Z-tune，肯让吗？', to: 'deal', cond: s => s.rapport.laohe >= 45 },
        { t: '我该走了，您保重身体。', to: null },
      ]},
      { text: '（他没抬头，手上还在给一台老 911 上蜡）坐。', opts: [
        { t: '（安静坐下，看他手里的活）', to: 'watch', rap: 3 },
        { t: '何伯，这种蜡在哪买？', to: 'care', rap: 2 },
      ]},
    ],
    praise: { text: '看不够？这面墙我摆了二十三年。最左边那排，当年一台才八百块，没人要。', opts: [
      { t: '所以现在您也不会卖。', to: 'intel', rap: 2 },
      { t: '收藏到最后，是藏品留人，还是人留藏品？', to: 'philosophy', rap: 5 },
    ]},
    watch: { text: '（半小时后，他才开口）你知道我为什么不用机器抛光？手上有温度，才知道漆有多薄。', opts: [
      { t: '那您教教我怎么摸漆。', to: 'care', rap: 6 },
      { t: '我愿意等，您先忙。', to: 'philosophy', rap: 4 },
    ]},
    care: { text: '漆怕晒，胶怕干，盒子怕潮。三句话，够你用十年。', opts: [
      { t: '我记下了。（获得保养知识：藏品老化速度降低）', to: null, effect: s => { s.flags.add('care_tip'); s.rep += 20; } },
    ]},
    philosophy: { text: '我收了一辈子，最后发现最值钱的那台，是当年我儿子送我的生日礼物——才六十块钱。', opts: [
      { t: '……我懂了。', to: null, rap: 3, effect: s => { s.flags.add('laohe_story'); s.rep += 40; } },
    ]},
    intel: { text: '扫货的是胖虎那伙人。他们不识货，只认编号。编号小、盒子红的，全要。', opts: [
      { t: '那我该避开热点？', to: 'avoid', rap: 2 },
      { t: '您手里有货想出吗？', to: 'deal', cond: s => s.rapport.laohe >= 45 },
    ]},
    avoid: { text: '对。人挤的地方，价格是虚的。真正的好东西，都在没人翻的盒子里。', opts: [
      { t: '（获得行情直觉：未来 3 次交易，行情信息更透明）', to: null, effect: s => { s.flags.add('intel_hint'); s.rep += 30; } },
    ]},
    deal: { text: 'Z-tune 不卖。但我可以让你——先让我看看你的展厅。摆得干净，我们再谈。', opts: [
      { t: '成交，随时欢迎您来。', to: null, effect: s => { s.flags.add('laohe_visit'); s.rapport.laohe += 5; } },
    ]},
  },

  /* ---------- 小七：冷门卖家，信息换信息 ---------- */
  xiaoqi: {
    start: [
      { text: '哥，要货不要货？我这儿有台 1:64 的，你肯定没见过。', opts: [
        { t: '先说是什么。', to: 'what' },
        { t: '又是炒货？我这阵子没兴趣。', to: 'cold', rap: -3 },
        { t: '（把一份冷门行情丢给他）拿这个换。', to: 'trade_intel', cond: s => s.flags.has('intel_hint') },
      ]},
      { text: '（他翻着手机，屏幕上是密密麻麻的群消息）……等一下，我回个价。', opts: [
        { t: '（静静等他回完）', to: 'what', rap: 2 },
      ]},
    ],
    what: { text: 'DMH 的 330 P4，92 台限量，带胡桃木底座。现货，加价一千。', opts: [
      { t: '一千？你这是友情价还是抢劫价。', to: 'bargain' },
      { t: '我要，但得先看实物。', to: 'see', cond: s => s.cash >= 2000 },
      { t: '算了，等展会上再说。', to: null },
    ]},
    cold: { text: '行啊，等你想通了再来，那时候可就不止这个价了。', opts: [
      { t: '（叹气）……回来，让我看看。', to: 'what', rap: 2 },
      { t: '（转身离开）', to: null },
    ]},
    trade_intel: { text: '（眼睛亮了） ……行，这台 YM 的 P72，我按原价给你。', opts: [
      { t: '爽快。', to: null, effect: s => { s.flags.add('xiaoqi_deal'); s.rapport.xiaoqi += 8; } },
    ]},
    bargain: { text: '（笑）五百，再少我得倒贴。', opts: [
      { t: '三百，现金。', to: 'bargain2' },
      { t: '六百，但你得告诉我下一批哪天到。', to: 'bargain_info' },
    ]},
    bargain2: { text: '三百五，不能再少了。哥，你这是在要我命。', opts: [
      { t: '成交。', to: null, effect: s => { s.cash -= 350; s.flags.add('got_dmh_p4'); } },
      { t: '谢谢，下次再聊。', to: null, rap: 2 },
    ]},
    bargain_info: { text: '行，六百。下批到货是展会前一周，你盯紧我朋友圈。', opts: [
      { t: '（获得情报：下一批到货时间）', to: null, effect: s => { s.cash -= 600; s.flags.add('xiaoqi_next_drop'); } },
    ]},
    see: { text: '跟我来，货在车里。看清了可别反悔。', opts: [
      { t: '（检查漆面、底座、编号）……我要了。', to: null, effect: s => { s.flags.add('got_dmh_p4'); } },
      { t: '漆有一道细纹，五折。', to: 'bargain' },
    ]},
  },

  /* ---------- Elena：品牌专员，只认长期客户 ---------- */
  elenaz: {
    start: [
      { text: 'Mr. Lin，很高兴见到你。今天的预约是关于限量款的预定资格，对吗？', opts: [
        { t: '对。我想进内部名单。', to: 'list', cond: s => s.rep >= 900 },
        { t: '先不谈生意。你在国内习惯吗？', to: 'smalltalk' },
        { t: '我想申请一款指定编号。', to: 'number', cond: s => s.rapport.elenaz >= 60 },
      ]},
    ],
    smalltalk: { text: '（笑）习惯了。只是每次展会，我都要解释一遍"树脂为什么比合金贵"。', opts: [
      { t: '因为树脂能做出更薄的件，但不能摔。', to: 'list', rap: 5 },
    ]},
    list: { text: '内部名单的条件：过去 12 个月，你在我们品牌累计消费满 3 万元，且无转卖记录。', opts: [
      { t: '我保证不转卖。', to: 'promise' },
      { t: '如果我只差一点呢？', to: 'almost' },
    ]},
    promise: { text: '（她递来一份英文协议）签名。违约，名单除名，且不退还定金。', opts: [
      { t: '（签名，获得内部预定资格）', to: null, effect: s => { s.flags.add('vip_order'); s.rep += 100; } },
      { t: '（犹豫）我再考虑一下。', to: null },
    ]},
    almost: { text: '那我建议你先买一台常规款，把消费记录做上去。规则之外，没有例外。', opts: [
      { t: '明白，我这就去。', to: null, rap: 2 },
    ]},
    number: { text: '指定编号需要额外 30% 的溢价，且只对 C10 品相承诺。你确定？', opts: [
      { t: '确定。我要 07 号。', to: null, effect: s => { s.flags.add('number_07'); s.rapport.elenaz += 5; } },
    ]},
  },

  /* ---------- Quinn：策展人，看故事 ---------- */
  quinn: {
    start: [
      { text: '你的展馆我看过，光打得不错，但藏品没有"话"。', opts: [
        { t: '什么叫"话"？', to: 'story' },
        { t: '（递上收藏志）这是我每一台车的来历。', to: 'journal', cond: s => s.flags.has('journal') },
      ]},
    ],
    story: { text: '一台车，为什么在你手里？它从哪来，值不值得被记住？没有故事的展馆，只是库房。', opts: [
      { t: '那我写一篇收藏志，再请您来。', to: null, effect: s => { s.flags.add('journal'); s.rep += 50; } },
      { t: '价格本身就够说明一切了。', to: 'price', rap: -2 },
    ]},
    price: { text: '（摇头）价格是最无聊的故事。', opts: [ { t: '……我再想想。', to: null } ]},
    journal: { text: '（认真读完）……下季度的藏家特展，给你留一个位置。', opts: [
      { t: '谢谢，我会把叙事做好。', to: null, effect: s => { s.flags.add('expo_invite'); s.rep += 200; s.rapport.quinn += 10; } },
    ]},
  },

  /* ---------- 宋鉴定：只认证据 ---------- */
  drsong: {
    start: [
      { text: '鉴定前先说明：我只出结论，不出人情。', opts: [
        { t: '（把藏品递过去）帮我看这台。', to: 'check' },
        { t: '怎么看底盘刻字？', to: 'learn' },
      ]},
    ],
    learn: { text: '看三处：底盘刻字、证书语种、包装批次号。三者对不上，就是拼装货。', opts: [
      { t: '（获得鉴别知识：交易时可识别假货）', to: null, effect: s => { s.flags.add('auth_learn'); s.rep += 30; } },
    ]},
    check: { text: '……刻字清晰，证书语种匹配，漆面无重喷痕迹。真品，品相 C9。', opts: [
      { t: '（获得鉴定报告：该藏品挂牌价 +10%）', to: null, effect: s => { s.flags.add('appraised'); s.rep += 20; } },
    ]},
  },

  /* ---------- 周总：宿敌主线 ---------- */
  bosszhou: {
    start: [
      { text: '你就是最近圈子里传的那个新人？我出三倍，你那台 R34 Z-tune 让给我。', opts: [
        { t: '不卖。', to: 'refuse' },
        { t: '三倍？那你一定知道它背后还有什么。', to: 'probe', cond: s => s.flags.has('laohe_story') },
        { t: '（报价）五倍，你手里那台也归我。', to: 'counter', cond: s => s.rep >= 4000 },
      ]},
    ],
    refuse: { text: '（笑）有意思。这圈子，早晚你会碰到我。', opts: [ { t: '（记住了）', to: null, rap: 2 } ]},
    probe: { text: '……你也听过那个故事？（沉默片刻）那我们改天，好好谈。', opts: [
      { t: '（好，我们好好谈。）', to: null, rap: 5, effect: s => { s.flags.add('zhou_respect'); s.rep += 60; } },
    ]},
    counter: { text: '（他盯着你看了很久）……成交。传奇收藏家，名副其实。', opts: [
      { t: '（获得周总的藏品，声望大成，主线终局推进）', to: null, effect: s => { s.flags.add('zhou_deal'); s.rep += 500; } },
    ]},
  },
};

// 按好感度取对话起始节点（同一 NPC 在不同阶段也会换开场白）
export function getNode(npcId, key, state) {
  const tree = DIALOGUE[npcId]; if (!tree) return null;
  const pool = tree[key] || tree.start;
  const nodes = Array.isArray(pool) ? pool : [pool];
  const valid = nodes.filter(n => !n.cond || n.cond(state));
  return valid.length ? rand(valid) : null;
}
