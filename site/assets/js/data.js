/*
 * DRC 홈페이지의 내용이 모두 이 파일에 있습니다. 화면을 고치지 않고 이 파일만 바꾸면 됩니다.
 *
 *   sample     예시 데이터가 남아 있는 곳. true인 동안 화면에 "예시" 안내가 붙습니다.
 *   contact    문의를 받는 곳. 비어 있으면 입부 문의 폼이 "아직 연결되지 않았습니다"라고 알립니다.
 *   members    멤버 한 사람이 한 줄. 연혁의 크루 시트가 id로 사람을 가리킵니다.
 *   sheetSample  크루 시트의 예시 명단에만 나오는 예시 인물. 멤버 페이지에는 나오지 않습니다.
 *   regattas   대회 하나가 한 줄. results는 수상 기록, boats는 크루 시트(자리 → 멤버 id).
 *   course     DRC history의 코스. 연도 표지 하나가 한 줄.
 *   resources  자료실 목록.
 *
 * 실제 기록: 연혁·수상(regattas의 name/date/venue/results), 기사·영상 링크, OB 멤버의 이름·학번·직책.
 * 예시:      재학생 멤버(옛이야기 속 이름), OB 멤버의 자리·소개와 일부 그림(임시), 크루 시트의 자리 배정과 그 인물, 훈련 주간표.
 */
window.DRC_DATA = {
  sample: { members: true, crews: true, training: true, join: true },

  contact: {
    email: '',          // 예: 'drc@example.com' — 채우면 폼이 메일 앱으로 문의를 엽니다.
    formEndpoint: '',   // 예: Formspree·Google Apps Script 주소 — 채우면 폼이 여기로 보냅니다.
    instagram: '',      // 예: 'https://instagram.com/…'
    kakao: '',          // 오픈채팅 주소
    portal: 'https://my.dgist.ac.kr/'
  },

  /* ------------------------------------------------------------------ 멤버 (OB 임원은 실제 이름, 재학생은 예시) */
  // status: 'student' | 'ob'   seat: 'C' | 'S' | '7'…'2' | 'B'   side: 'stroke' | 'bow' | 'cox'
  // role: 임원이면 직책을 적습니다. 재학생: '부장' | '차장' | '주장'   OB: '대표' | '총무' | '훈련부장' | '홍보부장' | '계획부장'
  //       적힌 사람은 멤버 페이지의 "재학생 임원" / "OB 임원" 묶음에 이 순서대로 한 번 더 나옵니다.
  // visibility: 'full'(전체 공개) | 'field'(소속 비공개) | 'name'(이름만)
  // look: 캐릭터 그림이 나오기 전까지 쓰는 기본 캐릭터의 생김새. hair: short | crop | side | bob | long | pony
  //       style: '3d'를 적으면 3D 애니메이션 느낌의 캐릭터로 그립니다(시험 중).
  //       seed: 다른 사람의 id를 적으면 그 사람과 똑같은 기본 캐릭터가 나옵니다(얼굴형과 표정이 id에서 정해지기 때문입니다).
  // image: 캐릭터 그림 파일의 경로(예: 'assets/img/crew/hong-gildong.svg'). SVG와 PNG 모두 됩니다.
  //        적으면 기본 캐릭터 대신 그 그림이 카드에 들어갑니다. 카드의 바탕, 원, 자리 번호, 노는 그대로 남습니다.
  //        그림은 사람만, 배경은 투명하게, 240×274 비율의 상반신으로 그립니다(아래 끝이 카드 아래 끝에 맞닿습니다).
  //        지우면 look대로 그린 기본 캐릭터로 돌아갑니다.
  members: [
    // ---- OB 임원. 이름·학번·직책은 실제입니다. 자리는 임시 값이고, 소개도 임시로 적어 두었습니다(유경현의 약력은 실제).
    //      image가 .webp인 사람은 본인의 캐릭터 그림이고, 나머지는 예시 인물의 그림을 빌린 임시 그림입니다.
    { id: 'kim-beomdo', name: '김범도', cohort: 16, status: 'ob', role: '대표', seat: '4', side: 'stroke', visibility: 'full',
      now: 'DRC OB 대표',
      career: [], education: ['DGIST 16학번'],
      rowing: ['OB 모임을 대표하고 재학생 크루와 OB를 잇습니다'],
      honours: [],
      image: 'assets/img/crew/kim-beomdo.webp',
      look: { hair: 'side', skin: 'b', seed: 'jang-gilsan' } },
    { id: 'nam-jinhwa', name: '남진화', cohort: 14, status: 'ob', role: '총무', seat: 'S', side: 'stroke', visibility: 'full',
      now: 'DRC OB 총무',
      career: [], education: ['DGIST 14학번'],
      rowing: ['OB 회비와 살림을 맡습니다'],
      honours: [],
      look: { style: '3d', hair: 'short', skin: 'a', seed: 'hong-gildong' } },
    { id: 'choi-minyong', name: '최민용', cohort: 15, status: 'ob', role: '훈련부장', seat: '6', side: 'stroke', visibility: 'full',
      now: 'DRC OB 훈련부장',
      career: [], education: ['DGIST 15학번'],
      rowing: ['OB 승정과 훈련을 챙깁니다'],
      honours: [],
      image: 'assets/img/crew/im-kkeokjeong.svg',
      look: { hair: 'crop', skin: 'b', seed: 'im-kkeokjeong' } },
    { id: 'won-jaehui', name: '원재희', cohort: 16, status: 'ob', role: '홍보부장', seat: '2', side: 'stroke', visibility: 'full',
      now: 'DRC OB 홍보부장',
      career: [], education: ['DGIST 16학번'],
      rowing: ['DRC의 소식과 기록을 알립니다'],
      honours: [],
      image: 'assets/img/crew/won-jaehui.webp',
      look: { hair: 'short', skin: 'b', seed: 'kim-seondal' } },
    { id: 'yu-gyeonghyeon', name: '유경현', cohort: 17, status: 'ob', role: '계획부장', seat: 'B', side: 'bow', visibility: 'full',
      now: '연세대 CAS Lab 박사과정생',   // 약력은 본인이 준 실제 내용
      career: ['2021– 연세대 CAS Lab 석박사 통합과정'], education: ['DGIST 기초학부 학사'],
      rowing: ['2017–2019, 2024– 활동', '2026 계획부장'],
      honours: [{ regatta: '2017-univ', event: '너클포어 1,000m', result: '은메달' }],
      image: 'assets/img/crew/yu-gyeonghyeon.webp',
      look: { hair: 'short', skin: 'a' } },

    // ---- OB 부원. 이름·학번·사이드·그림은 실제입니다. 자리 번호는 임시 값입니다.
    //      약력은 전윤형만 받았습니다. 박지성·윤기범은 약력을 받으면 now, career, rowing, honours를 채웁니다.
    { id: 'park-jiseong', name: '박지성', cohort: 14, status: 'ob', seat: '2', side: 'stroke', visibility: 'full',
      now: '',
      career: [], education: ['DGIST 14학번'],
      rowing: [],
      honours: [],
      image: 'assets/img/crew/park-jiseong.webp',
      look: { hair: 'short', skin: 'a' } },
    { id: 'yun-gibeom', name: '윤기범', cohort: 17, status: 'ob', seat: '4', side: 'stroke', visibility: 'full',
      now: '',
      career: [], education: ['DGIST 17학번'],
      rowing: [],
      honours: [],
      image: 'assets/img/crew/yun-gibeom.webp',
      look: { hair: 'short', skin: 'a' } },
    { id: 'jeon-yunhyeong', name: '전윤형', cohort: 18, status: 'ob', seat: '6', side: 'stroke', visibility: 'full',
      now: '연세대 CAS Lab 박사과정생',
      career: ['2022– 연세대 CAS Lab 석박사 통합과정'], education: ['DGIST 기초학부 학사'],
      rowing: ['2018–2021, 2024– 활동', '2024–2025 계획부장'],
      honours: [{ regatta: '2018-univ-13', event: '에이트 2,000m', result: '금메달' }],
      image: 'assets/img/crew/jeon-yunhyeong.webp',
      look: { hair: 'short', skin: 'a' } },

    // ---- 재학생 (예시)
    { id: 'gyeonu', name: '견우', cohort: 23, status: 'student', role: '부장', seat: 'S', side: 'stroke', visibility: 'full',
      now: 'DGIST 기초학부 4학년',
      career: [], education: ['DGIST 기초학부 재학'],
      rowing: ['2024– 활동', '2026 부장'],
      honours: [{ regatta: '2026-univ-21', event: '남자 재학생 너클포어', result: '결승 6위' }],
      image: 'assets/img/crew/gyeonu.svg',
      look: { hair: 'side', skin: 'a' } },
    { id: 'jiknyeo', name: '직녀', cohort: 23, status: 'student', role: '차장', seat: 'C', side: 'cox', visibility: 'full',
      now: 'DGIST 기초학부 4학년',
      career: [], education: ['DGIST 기초학부 재학'],
      rowing: ['2024– 활동', '2026 차장', '너클포어 콕스'],
      honours: [{ regatta: '2026-univ-21', event: '남자 재학생 너클포어', result: '결승 6위' }],
      image: 'assets/img/crew/jiknyeo.svg',
      look: { hair: 'pony', skin: 'b', mic: true } },
    { id: 'heungbu', name: '흥부', cohort: 24, status: 'student', role: '주장', seat: '3', side: 'bow', visibility: 'full',
      now: 'DGIST 기초학부 3학년',
      career: [], education: ['DGIST 기초학부 재학'],
      rowing: ['2024– 활동', '2026 주장'],
      honours: [{ regatta: '2026-univ-21', event: '남자 재학생 너클포어', result: '결승 6위' }],
      look: { hair: 'crop', skin: 'a' } },
    { id: 'yeono', name: '연오', cohort: 24, status: 'student', seat: '2', side: 'stroke', visibility: 'full',
      now: 'DGIST 기초학부 3학년',
      career: [], education: ['DGIST 기초학부 재학'], rowing: ['2025– 활동'],
      honours: [{ regatta: '2026-univ-21', event: '남자 재학생 너클포어', result: '결승 6위' }],
      look: { hair: 'short', skin: 'b', glasses: true } },
    { id: 'seodong', name: '서동', cohort: 25, status: 'student', seat: 'B', side: 'bow', visibility: 'full',
      now: 'DGIST 기초학부 2학년',
      career: [], education: ['DGIST 기초학부 재학'], rowing: ['2025– 활동'],
      honours: [{ regatta: '2026-univ-21', event: '남자 재학생 너클포어', result: '결승 6위' }],
      look: { hair: 'short', skin: 'a' } },
    { id: 'seo', name: '세오', cohort: 24, status: 'student', seat: '7', side: 'bow', visibility: 'full',
      now: 'DGIST 기초학부 3학년',
      career: [], education: ['DGIST 기초학부 재학'], rowing: ['2025– 활동'], honours: [],
      look: { hair: 'long', skin: 'a', glasses: true } },
    { id: 'seonhwa', name: '선화', cohort: 25, status: 'student', seat: '4', side: 'stroke', visibility: 'full',
      now: 'DGIST 기초학부 2학년',
      career: [], education: ['DGIST 기초학부 재학'], rowing: ['2025– 활동'], honours: [],
      look: { hair: 'bob', skin: 'b' } },
    { id: 'arang', name: '아랑', cohort: 26, status: 'student', seat: '5', side: 'bow', visibility: 'full',
      now: 'DGIST 기초학부 1학년',
      career: [], education: ['DGIST 기초학부 재학'], rowing: ['2026– 활동'], honours: [],
      look: { hair: 'long', skin: 'b' } },
    { id: 'domi', name: '도미', cohort: 26, status: 'student', seat: '6', side: 'stroke', visibility: 'full',
      now: 'DGIST 대학원 석사과정',
      career: [], education: ['DGIST 대학원 재학'], rowing: ['2026– 활동'], honours: [],
      look: { hair: 'side', skin: 'b', glasses: true } }
  ],

  /* ------------------------------------------------------------------ 크루 시트에만 나오는 예시 인물 */
  // 아래 대회의 크루 시트(boats)가 아직 예시 명단이라, 그 자리를 채우는 옛이야기 속 인물을 여기에 남겨 둡니다.
  // 멤버 페이지와 메인의 명단에는 나오지 않습니다. 실제 크루 명단이 들어오면 이 목록을 통째로 지웁니다.
  sheetSample: [
    { id: 'hong-gildong', name: '홍길동', cohort: 14, seat: 'S', visibility: 'full', now: '반도체 기업 · 공정 엔지니어',
      image: 'assets/img/crew/hong-gildong.svg', look: { style: '3d', hair: 'short', skin: 'a' } },
    { id: 'seong-chunhyang', name: '성춘향', cohort: 15, seat: 'C', visibility: 'full', now: 'IT 기업 · 소프트웨어 엔지니어',
      image: 'assets/img/crew/seong-chunhyang.svg', look: { style: '3d', hair: 'long', skin: 'b', mic: true } },
    { id: 'lee-mongryong', name: '이몽룡', cohort: 14, seat: '7', visibility: 'full', now: 'DGIST · 박사과정',
      image: 'assets/img/crew/lee-mongryong.svg', look: { style: '3d', hair: 'side', skin: 'a', glasses: true } },
    { id: 'im-kkeokjeong', name: '임꺽정', cohort: 15, seat: '6', visibility: 'full', now: '자동차 기업 · 연구원',
      image: 'assets/img/crew/im-kkeokjeong.svg', look: { hair: 'crop', skin: 'b' } },
    { id: 'jeon-uchi', name: '전우치', cohort: 15, seat: '5', visibility: 'full', now: '로봇 스타트업 · 창업',
      look: { hair: 'short', skin: 'a', glasses: true } },
    { id: 'jang-gilsan', name: '장길산', cohort: 16, seat: '4', visibility: 'field', now: '정부출연연구소 · 연구원',
      look: { hair: 'side', skin: 'b' } },
    { id: 'park-munsu', name: '박문수', cohort: 16, seat: '3', visibility: 'full', now: '특허법인 · 변리사',
      look: { hair: 'crop', skin: 'a', glasses: true } },
    { id: 'kim-seondal', name: '김선달', cohort: 16, seat: '2', visibility: 'full', now: '해외 대학 · 박사후연구원',
      look: { hair: 'short', skin: 'b' } },
    { id: 'sim-cheong', name: '심청', cohort: 17, seat: 'B', visibility: 'full', now: '바이오 기업 · 연구원',
      image: 'assets/img/crew/sim-cheong.svg', look: { hair: 'bob', skin: 'a' } },
    { id: 'pyeonggang', name: '평강', cohort: 17, seat: 'S', visibility: 'full', now: '제약 기업 · 임상 연구',
      image: 'assets/img/crew/pyeonggang.svg', look: { style: '3d', hair: 'pony', skin: 'a' } },
    { id: 'ondal', name: '온달', cohort: 18, seat: '6', visibility: 'field', now: '배터리 · 셀 개발',
      look: { hair: 'crop', skin: 'b' } }
  ],

  /* ------------------------------------------------------------------ 대회 (기록은 실제, 자리 배정은 예시) */
  // results: 화면에 메달로 보이는 수상 기록. medal: 'gold' | 'silver' | 'bronze' | 'none'
  // boats:   크루 시트. class: '8+' | 'K4+' | '4+' | '4-' | '4x' | '2-' | '2x' | '1x'. crew: 자리 → 멤버 id (모르면 null)
  regattas: [
    { id: '2015-festival', year: 2015, date: '2015.08.24–30', name: '세계명문대학 조정축제', venue: '', en: 'World Rowing Festival',
      headline: '실내조정 2,000m 릴레이 남자부 은메달, 여자부 동메달',
      results: [
        { event: '실내조정 릴레이 남자부', medal: 'silver', rank: 2, label: '은메달' },
        { event: '실내조정 릴레이 여자부', medal: 'bronze', rank: 3, label: '동메달' }
      ],
      story: '실내조정 2,000m 릴레이에서 남자부 은메달, 여자부 동메달. 수상 마라톤에서는 네 대학의 선수들이 한 배에 섞여 타고 14km를 완주했습니다.',
      source: { label: '디지스트신문 DNA · 2015년 축제 현장', url: 'https://dgistdna.com/26' },
      boats: [] },
    { id: '2016-univ', year: 2016, date: '2016', name: '대학조정대회', venue: '', en: 'University Regatta',
      headline: '종합 우승',
      results: [{ event: '종합', medal: 'gold', rank: 1, label: '우승' }],
      story: '대학조정대회 종합 우승. 3연패의 첫 해입니다.',
      boats: [] },
    { id: '2017-jangbogo-43', year: 2017, date: '2017.07.01–02', name: '제43회 장보고기 전국조정대회', venue: '부산 서낙동강', en: 'Seonakdong River, Busan',
      headline: '전국 대회 출전',
      results: [],
      story: '부산 서낙동강에서 열린 전국 대회에 출전했습니다.',
      source: { label: '디지스트신문 DNA · 2017년 여름의 조정부', url: 'https://dgistdna.com/126' },
      boats: [] },
    { id: '2017-univ', year: 2017, date: '2017', name: '제12회 대학조정대회', venue: '', en: 'University Regatta',
      headline: '종합 우승 · 2연패',
      results: [{ event: '종합', medal: 'gold', rank: 1, label: '우승 · 2연패' }],
      story: '대학조정대회 종합 우승, 2연패.',
      boats: [] },
    { id: '2018-univ-13', year: 2018, date: '2018.07.27–28', name: '제13회 대학조정대회', venue: '미사리 조정경기장', en: 'Misari',
      headline: '종합 우승 3연패',
      results: [
        { event: '종합', medal: 'gold', rank: 1, label: '우승 · 3연패' },
        { event: '에이트 2,000m', medal: 'gold', rank: 1, label: '금메달' },
        { event: '남자 대학부 너클포어', medal: 'gold', rank: 1, label: '1위' },
        { event: '여자 대학부 너클포어', medal: 'bronze', rank: 3, label: '3위' }
      ],
      story: '에이트 2,000m 금메달, 남자 대학부 너클포어 1위, 여자 대학부 너클포어 3위. 세 척의 배가 함께 종합 우승 3연패를 만들었습니다.',
      source: { label: '영남일보 · 제13회 대학조정대회 결과', url: 'https://www.yeongnam.com/web/view.php?key=20180729.990011730484570' },
      boats: [
        { event: '에이트 2,000m', class: '8+', result: { medal: 'gold', rank: 1, label: '금메달' },
          crew: { C: 'seong-chunhyang', S: 'hong-gildong', 7: 'lee-mongryong', 6: 'im-kkeokjeong', 5: 'jeon-uchi', 4: 'jang-gilsan', 3: 'park-munsu', 2: 'kim-seondal', B: 'sim-cheong' } },
        { event: '남자 너클포어', class: 'K4+', result: { medal: 'gold', rank: 1, label: '1위' },
          crew: { C: 'seong-chunhyang', S: 'im-kkeokjeong', 3: 'jeon-uchi', 2: null, B: 'sim-cheong' } },
        { event: '여자 너클포어', class: 'K4+', result: { medal: 'bronze', rank: 3, label: '3위' },
          crew: { C: null, S: 'pyeonggang', 3: null, 2: null, B: null } }
      ] },
    { id: '2026-univ-21', year: 2026, date: '2026.07.25–26', name: '제21회 대학조정대회', venue: '충주 탄금호 국제조정경기장', en: 'Tangeumho, Chungju',
      headline: '졸업생 에이트 동메달 · 재학생 너클포어 결승 진출',
      results: [
        { event: '졸업생 에이트', medal: 'bronze', rank: 3, label: '동메달' },
        { event: '남자 재학생 너클포어', medal: 'none', rank: 6, label: '결승 6위 · 4:09.93' }
      ],
      story: '재학생 너클포어와 졸업생 에이트가 같은 대회에 나섰습니다. 졸업생 에이트 동메달, 남자 재학생 너클포어는 예선 4:07.69로 결승에 올라 4:09.93, 6위로 마쳤습니다.',
      source: { label: '디지스트신문 DNA · 제21회 대학조정대회 현장', url: 'https://dgistdna.com/1151' },
      boats: [
        { event: '졸업생 에이트', class: '8+', result: { medal: 'bronze', rank: 3, label: '동메달' },
          crew: { C: 'seong-chunhyang', S: 'im-kkeokjeong', 7: 'hong-gildong', 6: 'ondal', 5: 'jeon-uchi', 4: 'jang-gilsan', 3: 'park-munsu', 2: null, B: 'sim-cheong' } },
        { event: '남자 재학생 너클포어', class: 'K4+', result: { medal: 'none', rank: 6, label: '결승 6위 · 예선 4:07.69 · 결승 4:09.93' },
          crew: { C: 'jiknyeo', S: 'gyeonu', 3: 'heungbu', 2: 'yeono', B: 'seodong' } }
      ] }
  ],

  /* ------------------------------------------------------------------ DRC history 코스 */
  // y: 연도 표지. quiet: 멈춘 구간. events의 regatta는 위 대회의 id(크루 시트가 있으면 눌립니다).
  // story: 코스 아래 "기록" 목록에서 그 해에 붙는 이야기. link: 이야기의 출처.
  course: [
    { y: '2013', events: [{ n: 'DGIST 조정부 창단', r: '첫 노를 젓다. 스크롤하면 첫 스트로크가 시작됩니다.' }],
      title: '첫 노를 젓다', story: 'DGIST 조정부가 만들어졌습니다. 이 코스의 출발선입니다.',
      link: { label: '디지스트신문 DNA · 조정부 창단과 재건 인터뷰', url: 'https://dgistdna.com/1147' } },
    { y: '2015', events: [
        { n: '세계명문대학 조정축제', r: '실내조정 2,000m 릴레이 남자부 은메달 · 여자부 동메달', m: ['silver', '2'], regatta: '2015-festival' },
        { n: '수상 마라톤 14km', r: '네 대학의 선수들이 한 배로 완주' }] },
    { y: '2016', events: [{ n: '대학조정대회', r: '종합 우승', m: ['gold', '1'], regatta: '2016-univ' }] },
    { y: '2017', events: [
        { n: '대학조정대회', r: '종합 우승 · 2연패', m: ['gold', '1'], regatta: '2017-univ' },
        { n: '제43회 장보고기 전국조정대회', r: '부산 서낙동강 출전', regatta: '2017-jangbogo-43' }] },
    { y: '2018', events: [
        { n: '제13회 대학조정대회 · 미사리', r: '종합 우승 3연패 · 에이트 2,000m 금메달', m: ['gold', '1'], regatta: '2018-univ-13' },
        { n: '너클포어', r: '남자 대학부 1위 · 여자 대학부 3위', m: ['gold', '1'], regatta: '2018-univ-13' }] },
    { y: '2020–23', quiet: true, events: [{ n: '멈춘 구간', r: '코로나19로 단체 훈련과 대회가 끊겼습니다.' }],
      title: '멈춘 구간', story: '코로나19로 단체 훈련과 대회가 끊겼습니다. 배는 물 위에 그대로 있었습니다.' },
    { y: '2024', events: [{ n: '다시 한 배에', r: '선배들이 신입 부원을 다시 모으고 훈련을 재개' }],
      title: '다시 한 배에', story: '선배들이 신입 부원을 다시 모으고 훈련을 다시 시작했습니다. 끊겼던 줄이 여기서 이어집니다.',
      link: { label: '디지스트신문 DNA · 2026년 부장·차장 인터뷰', url: 'https://dgistdna.com/1147' } },
    { y: '2026', events: [
        { n: '제21회 대학조정대회 · 탄금호', r: '졸업생 에이트 동메달 · 재학생 너클포어 결승 6위', m: ['bronze', '3'], regatta: '2026-univ-21' },
        { n: '학생단체 승격', r: 'DGIST ‘기타 학생단체’로 승격' }],
      title: '학생단체 승격', story: '학교의 ‘기타 학생단체’로 승격했습니다. 같은 해 여름, 재학생과 졸업생이 같은 대회에 나갔습니다.' }
  ],

  /* ------------------------------------------------------------------ 자료실 */
  // kind: 필터 칩에 걸리는 종류(여러 개면 띄어쓰기). icon: 'doc' | 'video' | 'article' | 'guide'
  // url이 비어 있으면 "준비 중"으로 보입니다.
  resources: [
    { kind: 'pdf guide', icon: 'doc', meta: ['PDF · A4 1쪽', 'DRC 자료실'], title: '조정 입문 용어집',
      desc: '캐치부터 리커버리까지, 스트로크의 네 단계와 경기 종목 표기를 한 장에 정리했습니다.', action: 'PDF 받기', url: '', download: true },
    { kind: 'pdf', icon: 'doc', meta: ['PDF · A4 1쪽', 'DRC 자료실'], title: '조정 훈련 기록지',
      desc: '수상·실내 훈련의 구간별 시간, 거리, 분당 스트로크 수를 적는 기록지입니다.', action: 'PDF 받기', url: '', download: true },
    { kind: 'guide', icon: 'guide', meta: ['웹 가이드', '대한조정협회'], title: '조정 경기종목 한눈에 보기',
      desc: '싱글스컬부터 에이트까지, 종목별로 몇 명이 타고 한 사람이 노를 몇 개 잡는지 정리되어 있습니다.', action: '가이드 보기', url: 'https://rowing.sports.or.kr/rowing/game/' },
    { kind: 'video guide', icon: 'video', meta: ['영상 · 영어', 'Concept2'], title: '로잉머신 스트로크 배우기',
      desc: '에르고미터에서 캐치, 드라이브, 피니시, 리커버리로 이어지는 동작을 단계별로 보여 줍니다.', action: '영상 보기', url: 'https://www.concept2.com/training/rowing-technique' },
    { kind: 'video', icon: 'video', meta: ['영상', 'DGIST'], title: 'DGIST 조정부원의 하루',
      desc: 'DGIST 조정부원이 직접 전하는 훈련 일상과 조정부에 관한 문답을 담은 브이로그입니다.', action: '영상 보기', url: 'https://www.youtube.com/watch?v=Nf0iQVTIklU' },
    { kind: 'article', icon: 'article', meta: ['기사 · 2026.07.31', '디지스트신문 DNA'], title: '탄금호에서 치른 첫 공식 레이스',
      desc: '제21회 대학조정대회에 나선 DGIST 재학생과 졸업생 크루의 경기를 돌아봅니다.', action: '기사 읽기', url: 'https://dgistdna.com/1151' },
    { kind: 'article', icon: 'article', meta: ['인터뷰 · 2026.07.09', '디지스트신문 DNA'], title: '다시 노를 젓기까지',
      desc: '조정부장과 차장이 팀을 다시 꾸린 과정과 앞으로의 계획을 이야기합니다.', action: '기사 읽기', url: 'https://dgistdna.com/1147' },
    { kind: 'article', icon: 'article', meta: ['기사 · 2018.07.29', '영남일보'], title: '제13회 대학조정대회 결과',
      desc: 'DGIST 조정부가 종합 우승 3연패를 이룬 2018년 대회의 결과 기사입니다.', action: '기사 읽기', url: 'https://www.yeongnam.com/web/view.php?key=20180729.990011730484570' },
    { kind: 'article', icon: 'article', meta: ['기사 · 2015', '디지스트신문 DNA'], title: '2015 세계명문대학 조정축제',
      desc: '실내조정 릴레이와 14km 수상 마라톤이 열린 축제의 현장 기록입니다.', action: '기사 읽기', url: 'https://dgistdna.com/26' }
  ],

  /* ------------------------------------------------------------------ 훈련 (주간표는 예시) */
  training: {
    week: [
      { day: '월', kind: '실내', what: '에르고 지구력', note: '낮은 스트로크로 길게' },
      { day: '화', kind: '실내', what: '웨이트 · 코어', note: '' },
      { day: '수', kind: '실내', what: '에르고 인터벌', note: '500m 구간 반복' },
      { day: '목', kind: '쉼', what: '휴식 · 영상 보기', note: '지난 승정 영상을 같이 봅니다' },
      { day: '금', kind: '실내', what: '가벼운 에르고 · 스트레칭', note: '' },
      { day: '토', kind: '수상', what: '낙동강 승정', note: '새벽 출발, 크루별 수상 훈련' },
      { day: '일', kind: '쉼', what: '휴식', note: '' }
    ],
    season: [
      { when: '겨울', what: '체력', note: '에르고와 웨이트로 몸을 만듭니다' },
      { when: '봄', what: '승정', note: '물 위로 돌아와 크루를 맞춥니다' },
      { when: '여름', what: '대회', note: '용인에서 2,000m 코스에 적응하고 대회에 나갑니다' },
      { when: '가을', what: '신입 · 기본기', note: '새 부원이 첫 노를 잡습니다' }
    ]
  },

  /* ------------------------------------------------------------------ 입부 문의 (예시 — 실제 운영에 맞게 고쳐 주세요) */
  join: {
    firstMonth: [
      { title: '에르고와 용어', text: '로잉머신에서 스트로크의 네 단계를 배우고, 배 위에서 쓰는 말을 익힙니다.' },
      { title: '기본 동작', text: '캐치와 피니시 자세를 잡고, 선배와 짝을 지어 박자를 맞춰 봅니다.' },
      { title: '첫 승정', text: '낙동강에서 처음 배에 오릅니다. 안정적인 너클포어부터 탑니다.' },
      { title: '크루 배정', text: '체격과 박자를 보고 자리를 정합니다. 여기서부터 한 배입니다.' }
    ],
    faq: [
      { q: '운동을 해 본 적이 없는데 괜찮을까요?', a: '괜찮습니다. 지금 타는 사람들도 모두 여기서 처음 노를 잡았습니다. 첫 한 달은 기본 동작과 체력을 천천히 올리는 데 씁니다.' },
      { q: '시간은 얼마나 써야 하나요?', a: '학기 중에는 평일 실내 훈련과 주말 승정이 기본입니다. 시험 기간에는 훈련을 줄이고, 정확한 일정은 학기 초에 함께 정합니다.' },
      { q: '비용이 드나요?', a: '배와 노, 에르고미터는 클럽 장비를 씁니다. 회비와 대회 참가에 드는 비용은 모집 때 안내합니다.' },
      { q: '대학원생도 들어갈 수 있나요?', a: '들어올 수 있습니다. 학부생과 대학원생이 같은 배를 탑니다.' },
      { q: '수영을 못해도 되나요?', a: '승정할 때는 안전 수칙을 지키고 구명 장비를 갖춥니다. 걱정되는 점은 문의에 적어 주시면 첫 승정 전에 따로 안내합니다.' }
    ]
  }
};
