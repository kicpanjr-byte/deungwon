"""안내 문장을 신경망 음성(mp3)으로 미리 만들어 voice/ 와 voice.js 에 넣는다.
문장이나 할 일 이름을 바꾸면 다시 실행: pip install edge-tts 후 python tools/make_voice.py
이미 만든 문장은 건너뛴다. 아이 이름 같은 개인정보는 넣지 않는다(문장이 음성 서버로 전송됨)."""
import asyncio, hashlib, json, pathlib, re
import edge_tts

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'voice'; OUT.mkdir(exist_ok=True)
VOICE, RATE, PITCH = 'ko-KR-SunHiNeural', '-10%', '+15Hz'
app = (ROOT / 'app.js').read_text(encoding='utf-8')

tasks = re.findall(r"\{ id: '\w+', emoji: '[^']+', name: '([^']+)'", app)
tasks += ['쉬하기', '세수하기', '양치하기', '이 닦기', '선크림 바르기', '로션 바르기', '가방 챙기기', '가방 메기', '겉옷 입기', '외투 입기', '신발 신기',
          '마스크 쓰기', '물 마시기', '유산균 먹기', '비타민 먹기', '머리 빗기']
SPOKEN = {'쉬·세수·양치': '쉬하고, 세수하고, 양치하기', '선크림·로션 바르기': '선크림이랑 로션 바르기'}

block = app[app.index('const STICKER_SET = {'):app.index("const SHINY")]
animals = [m for w in re.sub(r"^\s*\S+: `|`,?$", ' ', block, flags=re.M).split() for m in re.findall(r'^[^가-힣]+([가-힣]+)$', w)]
praise = re.findall(r"'([^']+)'", re.search(r'const PRAISE = \[(.*?)\];', app).group(1))

lines = {}
def add(text, spoken=None): lines[text] = spoken or text
for t in tasks:
    s = SPOKEN.get(t, t)
    add(f'{t}!', f'{s}!'); add(f'이번에는 {t}!', f'이번에는 {s}!'); add(f'첫 번째는 {t}!', f'첫 번째는, {s}!')
for a in animals:
    add(f'{a} 스티커를 받았어요.'); add(f'반짝이 {a} 스티커를 받았어요.')
for m in (3, 5, 10, 15, 20, 25, 30): add(f'{m}분 타이머 시작!')
for p in praise + ['와, 다 했어요!', '스티커를 받았어요.', '이제 나무에 물을 주세요!', '이제 유치원에 가요!', '나무가 쑥 자랐어요!',
    '나무가 물을 꿀꺽꿀꺽 마셔요.', '고마워요!', '좋은 아침!', '타이머 시작!', '10분 남았어요.', '5분 남았어요.', '조금만 서둘러요.',
    '시간이 다 됐어요!', '시간 다 됐어요!', '다 하면 초록 버튼을 눌러요.', '오늘도 정말 잘했어요!', '유치원에서 재미있게 놀아요.',
    '밥 먹고 약도 먹어요!', '먼저 일어났어요 버튼을 눌러요!', '안녕!', '오늘도 같이 준비해 보자!', '다음 할 일을 해 보자!', '이걸 해 보자!']:
    for s in re.split(r'(?<=[.!?])\s+', p): add(s)

async def main():
    sem = asyncio.Semaphore(8); clips = {}; failed = []
    async def one(text, spoken):
        name = hashlib.md5(f'{VOICE}{RATE}{PITCH}{spoken}'.encode()).hexdigest()[:10]
        f = OUT / f'{name}.mp3'; clips[text] = name
        if f.exists() and f.stat().st_size > 1000: return
        async with sem:
            for n in range(3):
                try:
                    data = b''.join([c['data'] async for c in edge_tts.Communicate(spoken, VOICE, rate=RATE, pitch=PITCH).stream() if c['type'] == 'audio'])
                    if len(data) > 1000: f.write_bytes(data); return
                except Exception as e: err = e
                await asyncio.sleep(1 + n)
            failed.append(text)
    await asyncio.gather(*(one(t, s) for t, s in lines.items()))
    if failed: raise SystemExit(f'실패 {len(failed)}개, 다시 실행하세요: {failed[:5]}')
    keep = set(clips.values())
    for f in OUT.glob('*.mp3'):
        if f.stem not in keep: f.unlink()
    (ROOT / 'voice.js').write_text('/* tools/make_voice.py 가 만든 파일: 문장 → voice/이름.mp3 */\nconst VOICE_CLIPS = ' + json.dumps(dict(sorted(clips.items())), ensure_ascii=False, indent=0) + ';\n', encoding='utf-8')
    print(len(tasks), '할 일', len(animals), '동물', len(clips), '문장', sum(f.stat().st_size for f in OUT.glob('*.mp3')) // 1024, 'KB')
asyncio.run(main())
