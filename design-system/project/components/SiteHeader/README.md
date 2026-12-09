# SiteHeader

모든 페이지 위에 붙는 머리: DRC 워드마크, 네 개의 메뉴, 오른쪽의 입부 문의 버튼.

- 메뉴는 넷으로 고정한다: 클럽 소개 · 멤버 · DRC history · 자료실. 입부 문의는 메뉴가 아니라 버튼이다.
- 지금 있는 페이지의 링크에 `aria-current="page"`를 준다. 밑줄이 그것을 표시한다.
- 워드마크는 인라인 SVG로 넣고 색은 `brand-mark`를 따른다. 옆의 "DGIST ROWING CLUB"은 `text-label` 두 줄.
- 화면 위에 고정한다(`position: sticky`). 높이는 `size-header`, 아래에 `line` 1px.
- 히어로 사진 위에 겹치지 않는다. 헤더는 항상 `ground` 면 위에 있다.
- 680px 이하에서는 메뉴를 접고 두 줄짜리 여닫이 버튼을 둔다. 입부 문의 버튼은 접지 않는다.

넣는 것: 현재 페이지가 어느 것인지만.
