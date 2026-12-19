export const TEXT = {
  en: {
    title: 'Pick your fish', lead: 'Choose the fish to keep in your tank.',
    leadN: 'Your tank has room for {n} spaces (a legendary fish takes 3). The line below updates as you pick; press Update preview to see the tank.',
    previewBtn: 'Update preview',
    user: 'GitHub username', go: 'Show my fish', notFound: 'No GitHub user with that name.', outage: 'GitHub is not answering right now. Please try again in a few minutes.',
    picked: 'Picked', clear: 'Clear', theme: 'Theme', auto: 'Auto', day: 'Day', night: 'Night', size: 'Size', luckyCap: 'Lucky glow', luckyAll: 'As earned',
    preview: 'Preview', markdown: 'Paste this into your README', copy: 'Copy', copied: 'Copied', buddy: 'Buddy', none: 'No fish yet. Every 5 contributions brings one.',
    trophy: 'From an achievement', event: 'Holiday fish',
  },
  ko: {
    title: '물고기 고르기', lead: '어항에 넣을 물고기를 고릅니다.',
    leadN: '지금 어항에는 {n}칸이 있습니다(전설 물고기는 3칸). 고르면 아래 줄은 바로 바뀌고, 어항 그림은 미리보기 버튼을 누르면 바뀝니다.',
    previewBtn: '미리보기',
    user: 'GitHub 아이디', go: '내 물고기 보기', notFound: '그 이름의 GitHub 사용자가 없습니다.', outage: 'GitHub가 지금 응답하지 않습니다. 몇 분 뒤에 다시 시도해 주세요.',
    picked: '고른 물고기', clear: '모두 빼기', theme: '테마', auto: '자동', day: '낮', night: '밤', size: '크기', luckyCap: '럭키 빛', luckyAll: '얻은 그대로',
    preview: '미리보기', markdown: 'README에 이 줄을 붙여 넣으세요', copy: '복사', copied: '복사했습니다', buddy: '단짝', none: '아직 물고기가 없습니다. GitHub 활동 5번마다 한 마리씩 들어옵니다.',
    trophy: '업적으로 얻은 물고기', event: '기념 물고기',
  },
} as const;
export type Lang = keyof typeof TEXT;
