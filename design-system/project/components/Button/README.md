# Button

화면이 가장 바라는 행동 하나를 맡는 버튼과, 그 옆의 조용한 버튼, 밑줄 링크.

- **기본** `drc-button` — `action` 채움에 `on-action` 글자. 한 화면(한 구역)에 하나만 둔다. day에서는 `brand-deep`, night에서는 `brand-sky`가 된다.
- **조용한** `drc-button drc-button--quiet` — `line-strong` 테두리만. 기본 버튼 옆의 두 번째 선택.
- **작은** `drc-button--sm` — 헤더 안의 "입부 문의". 앞에 `oars` 아이콘을 둘 수 있다.
- **링크** `drc-link` — 문장 끝의 이동("연혁 자세히 보기"). 새 창으로 열리면 뒤에 `external` 아이콘을 붙인다.

넣는 것: 글자(2–6자의 한글 동사구), 필요하면 앞 아이콘 하나, `href`. 글자에는 `text-button`을 함께 준다.

쓰지 않는 것: 느낌표, "클릭", 두 줄짜리 라벨, 기본 버튼 두 개를 나란히.
