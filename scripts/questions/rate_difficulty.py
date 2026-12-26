#!/usr/bin/env python3
"""リスニングと読解の問題の難易度を、docs/difficulty-criteria.md の基準で機械的に目安判定する。

使い方(リポジトリのルートで):
    python3 scripts/questions/rate_difficulty.py                 # 問題集全体の集計
    python3 scripts/questions/rate_difficulty.py <file.json> ... # セットごとの点と、difficulty との差
    python3 scripts/questions/rate_difficulty.py --csv out.csv   # 全セットの項目別の点
    python3 scripts/questions/rate_difficulty.py --gap           # 形式ごとに、ラベル・判定の分布と目標の差(不足するレベル)

必要なもの: pip install wordfreq(単語の頻度)。
語の重なりや設問の型から当てる簡易な判定で、人の判断の代わりにはならない。
TOEIC Part 1・2 の物差しは未整備なので、判定の対象にしない。
"""
import collections
import csv
import json
import re
import statistics as st
import sys
from pathlib import Path

from wordfreq import zipf_frequency as zf

R = Path(__file__).resolve().parents[2] / "backend/src/main/resources/questions"


def load(pattern):
    return [s for f in sorted(R.glob(pattern)) for s in json.loads(f.read_text(encoding="utf-8"))]


W = load("wordbook/*.json")
I = load("idioms/idioms-*.json")
L = load("listening/*.json")
P = load("reading/*.json")

def forms(w):
    f={w,w+'s',w+'es',w+'d',w+'ed',w+'ing'}
    if w.endswith('e'): f|={w[:-1]+'ing'}
    if w.endswith('y'): f|={w[:-1]+'ies',w[:-1]+'ied'}
    if re.search(r'[^aeiou][aeiou][^aeiouwxy]$',w): f|={w+w[-1]+'ed',w+w[-1]+'ing'}
    return f
idx={}
for w in W:
    if ' ' in w['word']: idx[w['word']]=(w['level'],w['word'])
    else:
        for x in forms(w['word']): 
            if x not in idx or x==w['word']: idx[x]=(w['level'],w['word'])
phr=[]
for i in I:
    t=i['phrase'].lower().split()
    if len(t)<2: continue
    head='(?:'+'|'.join(map(re.escape,sorted(forms(t[0]),key=len,reverse=True)))+')'
    phr.append((re.compile(r'\b'+head+r'\s+'+r'\s+'.join(map(re.escape,t[1:]))+r'\b'),i['difficulty'],i['phrase']))

STOP=set("the a an and or but of to in on at for with from by as is are was were be been being it its this that these those i you he she we they me him her us them my your his our their do does did have has had will would can could should may might not no so if then than there here what when where who why how which about into over after before up down out off just very too also more most some any all each one two three four five six get got go going".split())
def stem(w): return re.sub(r'(ing|ed|es|s|e)$','',w) if len(w)>4 else w
def clean(t): return re.sub(r'(?m)^(Man 2|Woman 2|Man|Woman|Narrator):\s*','',t or '')
def tokens(t): return re.findall(r"[A-Za-z]+(?:['’][a-z]+)?",t)
def cw(t): return {stem(w) for w in (x.lower() for x in tokens(t)) if len(w)>=3 and w not in STOP}
def sentences(t): return [s for s in re.split(r'(?<=[.!?])["”]?\s+|\n+',t) if re.search('[A-Za-z]',s)]
def proper(t):
    p=set()
    for s in sentences(t):
        ws=tokens(s)
        for w in ws[1:]:
            if w[0].isupper() and w!='I': p.add(w.lower())
    return p
LOWER=None
def lower_words():
    global LOWER
    if LOWER is None:
        LOWER={w for x in L+P for w in re.findall(r"\b[a-z]+\b",(x.get('script') or x.get('passage') or ''))}
    return LOWER
def lz(l):  # 活用・派生は元の形の頻度も見る
    c=[l]
    for suf,add in (('ies','y'),('ied','y'),('es',''),('s',''),('ed',''),('ed','e'),('ing',''),('ing','e'),('er',''),('ly','')):
        if l.endswith(suf) and len(l)-len(suf)>=3: c.append(l[:-len(suf)]+add)
    return max(zf(w,'en') for w in c)
def rare_words(t):
    ws=tokens(t); out=[]
    for w in ws:
        l=re.split("['’]",w.lower())[0]
        if len(l)<3 or (w[0].isupper() and l not in lower_words()): continue
        if lz(l)<3.9 or (l in idx and idx[l][0]>=3 and lz(l)<4.6): out.append(l)
    return out
def rare_rate(t):
    low=t.lower()
    n=len(rare_words(t))+sum(1 for rx,d,p in phr if d>=3 and rx.search(low))
    return 100*n/max(len(tokens(t)),1)
def band(x,cuts):  # cuts: 1,2,3,4 の上限
    for i,c in enumerate(cuts):
        if x<=c: return i+1
    return 5
CLAUSE=re.compile(r'\b(which|who|whom|whose|that|although|though|because|unless|whether|while|whereas|since|if|when|where|whereby|having|had|would|could|might)\b',re.I)
def grammar(t,cuts):
    ss=sentences(t)
    ml=st.mean(len(tokens(s)) for s in ss)
    cl=sum(len(CLAUSE.findall(s))+s.count(',')*0.5 for s in ss)/len(ss)
    return round((band(ml,cuts)+band(cl,[0.6,1.1,1.8,2.6]))/2+0.01)
ABS=re.compile(r'(tion|sion|ity|ment|ism|ness|ance|ence|ogy)s?$')
def abstract(t):
    ws=[w.lower() for w in tokens(t)]
    return band(100*sum(bool(ABS.search(w)) and len(w)>6 for w in ws)/max(len(ws),1),[2,4,6.5,9])
INFER=re.compile(r'imply|implies|mean when|means when|suggest|infer|most likely|probably|indicated|purpose|main (idea|point|topic)|author|attitude|opinion|concern',re.I)
def overlap(choice,unit):
    c=cw(choice)
    return len(c&cw(unit))/len(c) if c else 1.0
def qinfo(q,text):
    i='ABCD'.index(q['answer']); right=q['choices'][i]; wrong=[c for k,c in enumerate(q['choices']) if k!=i]
    units=sentences(text) or ['']
    best=max(overlap(right,u) for u in units)
    lure=sum(1 for c in wrong if cw(c)&cw(text))/len(wrong)
    return right,wrong,best,lure
REV=re.compile(r'\b(actually|instead|wait|but|however|although|though|unfortunately|no longer|changed|moved|cancel\w*|turned down|rather)\b',re.I)
def infer_score(q,text,best,multi):
    hard=bool(INFER.search(q['question'])); graphic='graphic' in q['question'].lower(); neg=' NOT ' in q['question']
    if best>=0.66: s=1
    elif best>=0.34: s=2
    else: s=3
    if hard: s+=1
    if neg or graphic: s+=1
    if multi and (hard or best<0.34): s+=1
    return min(s,5)
def choice_score(q,text,right,wrong,best,lure):
    para=2 if best<0.2 else 1 if best<0.5 else 0
    lu=1 if lure>=0.66 else 0
    voc=rare_rate(' '.join([q['question']]+q['choices']))
    return min(5,1+para+lu+(1 if voc>8 else 0))
QSCORES={}  # セットID → {'推論':[…], '設問選択肢':[…], '情報配置':[…]}(設問ごとの点。rate_questions.py が使う)
def listening(s):
    t=s['type']; script=s.get('script') or ''
    qs=s['questions']
    if t=='toeic-part1': script=' '.join(qs[0]['choices'])
    if t=='toeic-part2': script=' '.join([q['question']+' '+' '.join(q['choices']) for q in qs])
    body=clean(script)+('\n'+s['situation'] if s.get('situation') else '')
    ws=tokens(clean(script)); n=len(ws)
    f={}
    f['語彙']=band(rare_rate(body+'\n'+(s.get('graphic') or '')),[2,4.5,7,10])
    f['文法']=grammar(body,[8,11,15,19])
    cont=100*len(re.findall(r"[A-Za-z]['’](s|re|ve|ll|d|m|t)\b",script))/max(n,1)
    f['音声変化']=min(3,band(cont,[1,3]))
    nums=100*len(re.findall(r'\d+|\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|june|july|august|september|october|november|december|hundred|thousand|twenty|thirty|forty|fifty|noon|o\'clock)\b',body,re.I))/max(n,1)
    if t=='toeic-part2': f['情報量']=band(n/len(qs),[18,25,35,50])
    else: f['情報量']=min(5,band(n,[40,80,120,180])+(1 if nums>=6 else 0))
    spk=len(set(re.findall(r'(?m)^(Man 2|Woman 2|Man|Woman|Narrator):',script))) or 1
    rev=len(REV.findall(script))
    base=1 if t in('toeic-part1','toeic-part2') else 2 if spk<=2 else 3
    f['構成']=min(5,base+(1 if rev>=2 else 0)+(1 if rev>=4 else 0)+(1 if s.get('graphic') else 0))
    f['専門抽象']=abstract(body)
    infs=[];chs=[]
    for q in qs:
        if t=='toeic-part1':
            right=q['choices']['ABCD'.index(q['answer'])]
            infs.append(1 if not re.search(r'\bbeing\b|\bhas been\b|\bhave been\b',right) else 2)
            chs.append(band(rare_rate(' '.join(q['choices'])),[3,8,14,20]))
            continue
        if t=='toeic-part2':
            right,wrong,best,_=qinfo(q,q['question'])
            indirect=not re.match(r"(yes|no|sure|at|in|on|by|next|this|tomorrow|mr|ms|the|it's|i'll)\b",right,re.I)
            infs.append(3 if indirect else 1)
            lure=sum(1 for c in wrong if cw(c)&cw(q['question']))
            chs.append(min(5,1+(1 if indirect else 0)+lure))
            continue
        right,wrong,best,lure=qinfo(q,clean(script)+' '+(s.get('graphic') or ''))
        infs.append(infer_score(q,body,best,rev>=2 or bool(s.get('graphic'))))
        chs.append(choice_score(q,body,right,wrong,best,lure))
    QSCORES[s['id']]={'推論':list(infs),'設問選択肢':list(chs)}
    f['推論']=round(st.mean(infs)+0.01)
    f['設問選択肢']=round(st.mean(chs)+0.01)
    f['解答条件']={'toeic-part1':2,'toeic-part2':2,'toeic-part3':3,'toeic-part4':3,'eiken-part1':2,'eiken-part2':3,'eiken-part3':3}[t]
    if s.get('graphic'): f['解答条件']=5
    return f
MARK=re.compile(r'\b(however|although|though|despite|in spite of|therefore|thus|meanwhile|moreover|furthermore|nevertheless|nonetheless|in contrast|on the other hand|whereas|yet|consequently|instead|critics|some argue|supporters|opponents)\b',re.I)
def reading(s):
    t=s['type']; body=s['passage']
    if t in('toeic-part6','eiken-cloze'):  # 空所には正解を入れて読む
        for q in s['questions']:
            body=body.replace(q['question'],q['choices']['ABCD'.index(q['answer'])])
    docs=max(1,body.count('【Document'))
    body=re.sub(r'【Document[^】]*】','',body)
    n=len(tokens(body)); paras=[p for p in re.split(r'\n\s*\n',body) if p.strip()]
    f={}
    f['語彙']=band(rare_rate(body),[2.5,5,8,11])
    f['文法']=grammar(body,[10,14,18,23])
    f['文章量']=band(n,[100,180,300,450])
    mk=len(MARK.findall(body))
    base=1 if mk==0 else 2 if mk<=2 else 3 if mk<=4 else 4
    f['構成']=min(5,base+(docs-1))
    f['専門抽象']=abstract(body)
    disp=[];infs=[];chs=[]
    for q in s['questions']:
        cloze=bool(re.fullmatch(r'\[\d+\]',q['question'].strip()))
        right=q['choices']['ABCD'.index(q['answer'])]; wrong=[c for c in q['choices'] if c!=right]
        if cloze:
            sent=len(tokens(right))>=6
            conn=bool(MARK.fullmatch(right.strip(' ,'))) or bool(re.match(r'(as a result|for example|in other words|in addition|on the other hand|for instance|in fact)',right,re.I))
            infs.append(4 if sent else 3 if conn or (t=='eiken-cloze') else 1)
            disp.append(3 if sent or conn else 2 if t=='eiken-cloze' else 1)
            voc=rare_rate(' '.join(q['choices']))
            chs.append(min(5,2+(1 if t=='eiken-cloze' else 0)+(1 if sent else 0)+(1 if voc>=50 else 0)))
            continue
        text=body
        units=sentences(text)
        need=cw(right)&cw(text)
        best_para=max((len(need&cw(p))/len(need) for p in paras),default=1) if need else 0.5
        d=1 if best_para>=0.99 else 2 if best_para>=0.66 else 3 if best_para>=0.34 else 4
        if docs>1 and best_para<0.99: d+=1
        disp.append(min(5,d))
        _,_,best,lure=qinfo(q,text)
        infs.append(infer_score(q,text,best,best_para<0.66 or docs>1))
        chs.append(choice_score(q,text,right,wrong,best,lure))
    QSCORES[s['id']]={'情報配置':list(disp),'推論':list(infs),'設問選択肢':list(chs)}
    f['情報配置']=round(st.mean(disp)+0.01)
    f['推論']=round(st.mean(infs)+0.01)
    f['設問選択肢']=round(st.mean(chs)+0.01)
    k=len(s['questions'])
    f['解答条件']=min(5,{'toeic-part6':1,'eiken-cloze':2,'toeic-part7':1+docs-1,'eiken-long':3}[t]+(1 if k>=4 else 0)+(1 if k>=5 or n>400 else 0))
    return f
def level(total):
    return 1 if total<1.8 else 2 if total<2.6 else 3 if total<3.4 else 4 if total<4.2 else 5

# --- 形式ごとの物差し(docs/difficulty-criteria.md の 3)。各値は 1〜4 点の語数の上限で、超えると 5 点 ---
LENGTHS = {
    "toeic-part3": [85, 100, 115, 128],
    "toeic-part4": [80, 90, 100, 112],
    "eiken-part1": [75, 85, 95, 105],
    "eiken-part2": [140, 150, 160, 170],
    "eiken-part3": [80, 88, 95, 105],
    "eiken-cloze": [220, 250, 275, 295],
    "eiken-long": [380, 440, 480, 530],
    "toeic-part6": [110, 130, 145, 165],
}
NOT_RATED = {"toeic-part1", "toeic-part2"}


def rate_set(s):
    """(総合評価点, 難易度, 項目ごとの点) を返す"""
    t = s["type"]
    f = (listening if t.startswith(("toeic-part3", "toeic-part4", "eiken-part")) else reading)(s)
    # 形式で決まり、問題ごとに変えられない項目は平均に入れない
    for k in ("音声変化", "解答条件"):
        f.pop(k, None)
    if t.startswith("toeic"):
        f.pop("専門抽象", None)
    if t in LENGTHS:
        text = clean(s.get("script")) if s.get("script") else s.get("passage")
        f["情報量" if "情報量" in f else "文章量"] = band(len(tokens(text)), LENGTHS[t])
    m = sum(f.values()) / len(f)
    return round(m, 2), level(round(m + 1e-9, 4)), f


# --- 目標の比率(--gap 用)。リスニングは plan.js と同じ。読解は docs に数値が無いので次のとおり仮定している ---
#   5 まで作れる形式は 10/20/30/20/20%、作れない形式(英検 Part 1、TOEIC Part 6・7)は 4 を最高にして 12.5/25/37.5/25%
RATIO5 = [0.10, 0.20, 0.30, 0.20, 0.20]
RATIO4 = [0.125, 0.25, 0.375, 0.25, 0.0]
TARGET_RATIO = {
    "toeic-part3": RATIO5, "toeic-part4": RATIO5, "eiken-part1": RATIO4, "eiken-part2": RATIO5, "eiken-part3": RATIO5,
    "toeic-part6": RATIO4, "toeic-part7": RATIO4, "eiken-cloze": RATIO5, "eiken-long": RATIO5,
}


def apportion(ratio, n):
    """合計が n になるように比率で配る(最大剰余法)"""
    raw = [r * n for r in ratio]
    out = [int(v) for v in raw]
    for i in sorted(range(len(raw)), key=lambda i: -(raw[i] - out[i]))[: n - sum(out)]:
        out[i] += 1
    return out


def gap(sets):
    """形式ごとに、ラベルの分布・機械判定の分布・目標を並べ、判定ベースの不足(+は多い、-は足りない)を出す"""
    print("形式          n    ラベル L1〜L5       判定 L1〜L5         目標 L1〜L5         判定-目標")
    fmt = lambda xs: " ".join(f"{x:3}" for x in xs)
    for t, ratio in TARGET_RATIO.items():
        rs = [(s.get("difficulty"), rate_set(s)[1]) for s in sets if s["type"] == t]
        if not rs:
            continue
        n = len(rs)
        label = [sum(1 for a, _ in rs if a == l) for l in range(1, 6)]
        judged = [sum(1 for _, b in rs if b == l) for l in range(1, 6)]
        target = apportion(ratio, n)
        diff = " ".join(f"{j - g:+4}" for j, g in zip(judged, target))
        print(f"{t:12} {n:4}   {fmt(label)}   {fmt(judged)}   {fmt(target)}   {diff}")
    print("\n判定-目標 が負のレベルが、新しく作る(または書き直す)べきセット数の目安。")


def main(args):
    if args[:1] == ["--gap"]:
        return gap(L + P)
    out_csv = None
    if args[:1] == ["--csv"]:
        out_csv, args = args[1], args[2:]
    sets = [s for p in args for s in json.loads(Path(p).read_text(encoding="utf-8"))] if args else L + P
    rows = []
    for s in sets:
        if s["type"] in NOT_RATED:
            continue
        score, new, items = rate_set(s)
        rows.append({"id": s["id"], "type": s["type"], "difficulty": s.get("difficulty"),
                     "score": score, "rated": new, **items})
    if out_csv:
        keys = list(dict.fromkeys(k for r in rows for k in r))
        with open(out_csv, "w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=keys)
            w.writeheader()
            w.writerows(rows)
    elif args:
        for r in rows:
            mark = "" if r["difficulty"] == r["rated"] else "  ← difficulty と違う"
            items = " ".join(f"{k}{v}" for k, v in r.items() if k not in ("id", "type", "difficulty", "score", "rated"))
            print(f'{r["id"]} {r["type"]} difficulty={r["difficulty"]} 判定={r["rated"]} ({r["score"]}) {items}{mark}')
    else:
        for t in sorted({r["type"] for r in rows}):
            c = collections.Counter(r["rated"] for r in rows if r["type"] == t)
            print(f"{t:12} " + " ".join(f"{i}:{c[i]}" for i in range(1, 6)))


if __name__ == "__main__":
    main(sys.argv[1:])
