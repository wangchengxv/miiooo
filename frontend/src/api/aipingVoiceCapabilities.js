export const MINIMAX_SPEECH_28_HD_MODEL_ID = 'MiniMax-Speech-2.8-hd';
export const MINIMAX_SPEECH_28_HD_EMOTIONS = [
  'happy',
  'sad',
  'angry',
  'fearful',
  'disgusted',
  'surprised',
  'calm',
];

const BASE_EMOTIONS = MINIMAX_SPEECH_28_HD_EMOTIONS.join(',');
const MINIMAX_VOICE_DISPLAY_NAME_MAP = {
  'Reliable Executive': '稳重总裁',
  'Graceful Lady': '优雅女士',
  'Insightful Speaker': '睿智讲述',
  'Radiant Girl': '明朗少女',
  'Persuasive Man': '说服男声',
  'Lucky Robot': '幸运机器人',
  'Whisper Belle': '轻语佳人',
  'Gentle Lady': '温柔女士',
  'Podcast Host': '播客主持',
};

export function getMiniMaxLocalizedVoiceName(voiceId, name) {
  const normalizedName = String(name || '').trim();
  const normalizedVoiceId = String(voiceId || '').trim();
  if (normalizedName && MINIMAX_VOICE_DISPLAY_NAME_MAP[normalizedName]) {
    return MINIMAX_VOICE_DISPLAY_NAME_MAP[normalizedName];
  }
  if (normalizedVoiceId && MINIMAX_VOICE_DISPLAY_NAME_MAP[normalizedVoiceId]) {
    return MINIMAX_VOICE_DISPLAY_NAME_MAP[normalizedVoiceId];
  }
  return normalizedName || normalizedVoiceId;
}

export const AIPING_COMPATIBILITY_VOICE_GROUPS = [
  {
    key: 'compat',
    label: '兼容默认',
    note: '当前 AI Ping 连通性测试和前端兜底默认使用该 voice_id。',
    voices: [
      {
        voiceId: 'male-qn-qingse',
        name: '青涩男声',
        language: '中文',
        style: '兼容默认',
      },
    ],
  },
  {
    key: 'zh',
    label: '中文',
    note: '来自 MiniMax-Speech-2.8-hd 文档中的系统音色示例。',
    voices: [
      {
        voiceId: 'moss_audio_ce44fc67-7ce3-11f0-8de5-96e35d26fb85',
        name: '中文示例 A',
        language: '中文',
        style: '系统音色',
      },
      {
        voiceId: 'moss_audio_aaa1346a-7ce7-11f0-8e61-2e6e3c7ee85d',
        name: '中文示例 B',
        language: '中文',
        style: '系统音色',
      },
      {
        voiceId: 'Chinese (Mandarin)_Lyrical_Voice',
        name: '中文抒情',
        language: '中文',
        style: '抒情',
      },
      {
        voiceId: 'Chinese (Mandarin)_HK_Flight_Attendant',
        name: '港风乘务',
        language: '中文',
        style: '港风',
      },
    ],
  },
  {
    key: 'en',
    label: '英文',
    note: '来自 MiniMax-Speech-2.8-hd 文档中的系统音色示例。',
    voices: [
      {
        voiceId: 'English_Graceful_Lady',
        name: 'Graceful Lady',
        language: '英文',
        style: '优雅',
      },
      {
        voiceId: 'English_Insightful_Speaker',
        name: 'Insightful Speaker',
        language: '英文',
        style: '洞察',
      },
      {
        voiceId: 'English_radiant_girl',
        name: 'Radiant Girl',
        language: '英文',
        style: '明亮',
      },
      {
        voiceId: 'English_Persuasive_Man',
        name: 'Persuasive Man',
        language: '英文',
        style: '说服力',
      },
      {
        voiceId: 'moss_audio_6dc281eb-713c-11f0-a447-9613c873494c',
        name: '英文示例 A',
        language: '英文',
        style: '系统音色',
      },
      {
        voiceId: 'moss_audio_570551b1-735c-11f0-b236-0adeeecad052',
        name: '英文示例 B',
        language: '英文',
        style: '系统音色',
      },
      {
        voiceId: 'moss_audio_ad5baf92-735f-11f0-8263-fe5a2fe98ec8',
        name: '英文示例 C',
        language: '英文',
        style: '系统音色',
      },
      {
        voiceId: 'English_Lucky_Robot',
        name: 'Lucky Robot',
        language: '英文',
        style: '机器人',
      },
    ],
  },
  {
    key: 'jp',
    label: '日文',
    note: '来自 MiniMax-Speech-2.8-hd 文档中的系统音色示例。',
    voices: [
      {
        voiceId: 'Japanese_Whisper_Belle',
        name: 'Whisper Belle',
        language: '日文',
        style: '轻柔',
      },
      {
        voiceId: 'moss_audio_24875c4a-7be4-11f0-9359-4e72c55db738',
        name: '日文示例 A',
        language: '日文',
        style: '系统音色',
      },
      {
        voiceId: 'moss_audio_7f4ee608-78ea-11f0-bb73-1e2a4cfcd245',
        name: '日文示例 B',
        language: '日文',
        style: '系统音色',
      },
      {
        voiceId: 'moss_audio_c1a6a3ac-7be6-11f0-8e8e-36b92fbb4f95',
        name: '日文示例 C',
        language: '日文',
        style: '系统音色',
      },
    ],
  },
  {
    key: 'yue',
    label: '粤语',
    note: '使用这组 voice_id 时，文档要求同时传 `language_boost=Chinese,Yue`。',
    voices: [
      {
        voiceId: 'Cantonese_GentleLady',
        name: 'Gentle Lady',
        language: '粤语',
        style: '温柔',
        languageBoost: 'Chinese,Yue',
      },
      {
        voiceId: 'Cantonese_podacast_host_1',
        name: 'Podcast Host',
        language: '粤语',
        style: '播客',
        languageBoost: 'Chinese,Yue',
      },
    ],
  },
];

function toCapabilityVoice(voice, group) {
  return {
    id: '',
    voiceId: voice.voiceId,
    name: getMiniMaxLocalizedVoiceName(voice.voiceId, voice.name),
    originalName: voice.name,
    gender: '',
    ageGroup: '',
    language: voice.language || group.label,
    style: voice.style || group.label,
    emotions: BASE_EMOTIONS,
    previewUrl: '',
    provider: 'aiping-capability',
    isCustom: false,
    isFavorite: false,
    isCapability: true,
    supportsFavorite: false,
    capabilityGroup: group.label,
    capabilityNote: group.note || '',
    languageBoost: voice.languageBoost || '',
  };
}

export function getMiniMaxSpeech28HdVoiceCapabilityGroups() {
  return AIPING_COMPATIBILITY_VOICE_GROUPS.map((group) => ({
    ...group,
    voices: group.voices.map((voice) => toCapabilityVoice(voice, group)),
  }));
}

export function getMiniMaxSpeech28HdChineseCapabilityVoices() {
  return getMiniMaxSpeech28HdVoiceCapabilityGroups()
    .filter((group) => group.key === 'zh')
    .flatMap((group) => group.voices);
}

export function getMiniMaxSpeech28HdChineseVoiceCapabilityLines() {
  const chineseVoices = getMiniMaxSpeech28HdChineseCapabilityVoices();
  if (!chineseVoices.length) return [];

  return [
    'MiniMax-Speech-2.8-hd 中文 voice_id 能力',
    ...chineseVoices.map((voice) => `${voice.name}: ${voice.voiceId}`),
    '所选 voice_id 会透传到后端 AI Ping 配音请求的 voice_setting.voice_id',
  ];
}

export function getMiniMaxSpeech28HdCapabilityVoices() {
  return getMiniMaxSpeech28HdVoiceCapabilityGroups().flatMap((group) => group.voices);
}

export function findMiniMaxSpeech28HdCapabilityVoiceById(voiceId) {
  const normalized = String(voiceId || '').trim();
  if (!normalized) return null;
  return getMiniMaxSpeech28HdCapabilityVoices().find((voice) => voice.voiceId === normalized) || null;
}

export function isMiniMaxSpeech28HdModel(modelId) {
  return String(modelId || '').trim().toLowerCase() === MINIMAX_SPEECH_28_HD_MODEL_ID.toLowerCase();
}
