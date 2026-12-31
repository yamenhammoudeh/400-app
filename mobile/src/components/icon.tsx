import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';

type SymbolName = ComponentProps<typeof SymbolView>['name'];

// SF Symbols on iOS, Material Symbols on Android and web
const ICONS = {
  add: { ios: 'plus', android: 'add', web: 'add' },
  bell: { ios: 'bell', android: 'notifications', web: 'notifications' },
  bellActive: { ios: 'bell.badge.fill', android: 'notifications_active', web: 'notifications_active' },
  share: { ios: 'square.and.arrow.up', android: 'share', web: 'ios_share' },
  qr: { ios: 'qrcode', android: 'qr_code_2', web: 'qr_code_2' },
  person: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' },
  people: { ios: 'person.2', android: 'group', web: 'group' },
  personAdd: { ios: 'person.badge.plus', android: 'person_add', web: 'person_add' },
  personCheck: { ios: 'person.fill.checkmark', android: 'person_check', web: 'person_check' },
  trophy: { ios: 'trophy.fill', android: 'trophy', web: 'trophy' },
  leaderboard: { ios: 'chart.bar.fill', android: 'leaderboard', web: 'leaderboard' },
  heart: { ios: 'heart', android: 'favorite', web: 'favorite' },
  heartFill: { ios: 'heart.fill', android: 'favorite', web: 'favorite' },
  comment: { ios: 'bubble.left', android: 'chat_bubble', web: 'chat_bubble' },
  undo: { ios: 'arrow.uturn.backward', android: 'undo', web: 'undo' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  back: { ios: 'chevron.backward', android: 'arrow_back', web: 'arrow_back' },
  chevron: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
  copy: { ios: 'doc.on.doc', android: 'content_copy', web: 'content_copy' },
  eye: { ios: 'eye', android: 'visibility', web: 'visibility' },
  bolt: { ios: 'bolt.fill', android: 'bolt', web: 'bolt' },
  cards: { ios: 'suit.spade.fill', android: 'playing_cards', web: 'playing_cards' },
  home: { ios: 'house', android: 'home', web: 'home' },
  feed: { ios: 'rectangle.stack', android: 'dynamic_feed', web: 'dynamic_feed' },
  camera: { ios: 'camera', android: 'photo_camera', web: 'photo_camera' },
  mail: { ios: 'envelope', android: 'mail', web: 'mail' },
  lock: { ios: 'lock', android: 'lock', web: 'lock' },
  globe: { ios: 'globe', android: 'public', web: 'public' },
  link: { ios: 'link', android: 'link', web: 'link' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  more: { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' },
  medal: { ios: 'medal.fill', android: 'military_tech', web: 'military_tech' },
  fire: { ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' },
  send: { ios: 'paperplane.fill', android: 'send', web: 'send' },
  login: { ios: 'person.crop.circle.badge.checkmark', android: 'login', web: 'login' },
  history: { ios: 'clock.arrow.circlepath', android: 'history', web: 'history' },
  stars: { ios: 'sparkles', android: 'stars', web: 'stars' },
} as const satisfies Record<string, SymbolName>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color: string }) {
  return <SymbolView name={ICONS[name] as SymbolName} size={size} tintColor={color} />;
}
