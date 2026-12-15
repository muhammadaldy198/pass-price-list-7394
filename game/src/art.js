// art.js: original ASCII art drawn for this game: beast portraits, the outcome mountain and the credits line.

export const CREDITS = 'Original ASCII art & code, no external assets';

/** Six-line portraits, 12 columns wide, one per beast kind. */
export const PORTRAITS = {
  wolf: [
    String.raw`   /\   /\  `,
    String.raw`  /  \_/  \ `,
    String.raw` |  o   o  |`,
    String.raw`  \   v   / `,
    String.raw`   \ www /  `,
    String.raw`    '---'   `,
  ],
  ram: [
    String.raw` @@\___/@@  `,
    String.raw`@@  o o  @@ `,
    String.raw`    \ /     `,
    String.raw`    (_)     `,
    String.raw`   /| |\    `,
    String.raw`  '_' '_'   `,
  ],
  adder: [
    String.raw`     ____   `,
    String.raw`   _/ o  \~<`,
    String.raw`  / ____/   `,
    String.raw` / /        `,
    String.raw`( (_____    `,
    String.raw` \______)~~ `,
  ],
  wisp: [
    String.raw`  .  *  .   `,
    String.raw` * (o o) *  `,
    String.raw`  ( ~~~ )   `,
    String.raw` .  ) (  .  `,
    String.raw`   (   )    `,
    String.raw`  ' ~ ~ '   `,
  ],
  crow: [
    String.raw`     __     `,
    String.raw`   <(o )___ `,
    String.raw`    ( ____/ `,
    String.raw`    /||\    `,
    String.raw`     ||     `,
    String.raw`    _/\_    `,
  ],
  bats: [
    String.raw` /\  _  /\  `,
    String.raw`/  \(o)/  \ `,
    String.raw`\/\/ ^ \/\/ `,
    String.raw`  /\  _  /\ `,
    String.raw` /  \(o)/  \ `,
    String.raw` \/\/ ^ \/\/`,
  ],
  bear: [
    String.raw` (\_____/)  `,
    String.raw` /  o o  \  `,
    String.raw`|   (Y)   | `,
    String.raw` \  ---  /  `,
    String.raw` /|     |\  `,
    String.raw`(_|_____|_) `,
  ],
  ghoul: [
    String.raw`   .-""-.   `,
    String.raw`  / x  x \  `,
    String.raw`  |  /\  |  `,
    String.raw`  \ '--' /  `,
    String.raw`  /|;;;;|\  `,
    String.raw` ' |;;;;| ' `,
  ],
  yeti: [
    String.raw`   _.--._   `,
    String.raw`  ( o  o )  `,
    String.raw`  /\ == /\  `,
    String.raw` /  |  |  \ `,
    String.raw`(   |__|   )`,
    String.raw` \_/    \_/ `,
  ],
  maw: [
    String.raw` /\_/\___/\ `,
    String.raw`( O     O  )`,
    String.raw` \  VVVVV  /`,
    String.raw`  \ ^^^^^ / `,
    String.raw`  /\     /\ `,
    String.raw` /  \___/  \ `,
  ],
  warden: [
    String.raw`  [=====]   `,
    String.raw`  | o o |   `,
    String.raw` _|  -  |_  `,
    String.raw`| |#####| | `,
    String.raw`| |#####| | `,
    String.raw`  |_| |_|   `,
  ],
};

/** The mountain on the outcome screen; '@' marks where the run ended. */
export const MOUNTAIN = [
  String.raw`                    /\                    `,
  String.raw`                   /**\                   `,
  String.raw`          /\      /    \        /\        `,
  String.raw`         /  \    /  /\  \      /  \       `,
  String.raw`        /    \  /  /  \  \    /    \      `,
  String.raw`   /\  /  /\  \/  /    \  \__/  /\  \     `,
  String.raw`  /  \/  /  \    /  ..  \      /  \  \    `,
  String.raw` /   /  /    \  /  :  :  \    /    \  \   `,
  String.raw`/___/__/______\/___:__:___\__/______\__\  `,
  String.raw`  .  .  . :  . : . TRAIL . :  .  .  .  .  `,
];

/** The grave marker drawn over the mountain on DEATH. */
export const CAIRN = [
  String.raw`   _____   `,
  String.raw`  / RIP \  `,
  String.raw`  |  @  |  `,
  String.raw` _|_____|_ `,
];

export function portraitFor(kind) {
  return PORTRAITS[kind] || PORTRAITS.wolf;
}
