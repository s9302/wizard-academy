// Things you can ask the castle's people, besides their errands (quests.ts):
// what you say, and what they answer. Whoever isn't in here can still be asked
// to tell you something, which is the rest of their lines in npcs.ts.

export type Topic = { ask: string; answer: string[] };

export const MORE = "Tell me something.";
export const BYE = "Goodbye.";

export const TOPICS: Record<string, Topic[]> = {
  hagrid: [
    { ask: "What lives in the forest?", answer: ["Oh, all sorts! Deer, unicorns if yer quiet. An' some with more legs than yeh'd like. A Glimmer charm keeps those off."] },
    { ask: "How do I make friends with Buckbeak?", answer: ["Manners! Stop a few steps off an' give him a bow. If he bows back, yer in. If he doesn', walk backwards. Quick."] },
  ],
  sprout: [
    { ask: "Which plant is your favorite?", answer: ["The one that hasn't bitten anybody this week. It's a different one every week."] },
    { ask: "Any tips for the maze?", answer: ["Keep one hand on the hedge, and it'll lead you somewhere in the end. Count your fingers afterwards."] },
  ],
  flitwick: [
    { ask: "Which charm should I learn first?", answer: ["Glimmer! A light of your own. Everything else is easier when you can see what you've done wrong."] },
    { ask: "How do I undo a charm?", answer: ["Unravel, the very last one on your bar. Hearthward is better still: it stops the next one before it lands."] },
  ],
  sinistra: [
    { ask: "When is the best time to look at the stars?", answer: ["Once it's fully dark, up here, on a night in the middle of the week. The stars don't mind which. I do."] },
    { ask: "Do you ever see the sun?", answer: ["I've read about it. It's a perfectly ordinary star that stands too close."] },
  ],
  pince: [
    { ask: "Can you recommend a book?", answer: ["A quiet one."] },
    { ask: "What's behind the crooked book?", answer: ["There is no crooked book. If there were, it would be on the west wall, and you would leave it ALONE."] },
  ],
  luna: [
    { ask: "Do you get lonely?", answer: ["Not very. The portraits talk at night, if you don't look straight at them."] },
    { ask: "Where did your shoes go?", answer: ["On a walk, I expect. They usually come back on a Sunday. One of them brings me things."] },
  ],
  slughorn: [
    { ask: "Do you think I'm talented?", answer: ["I think you're standing in my study, asking exactly the right person. That's most of it."] },
    { ask: "What's the secret of a good party?", answer: ["Invite one person too many, and serve one pudding too few. They'll talk about it for years."] },
  ],
  hooch: [
    { ask: "How do I fly better?", answer: ["Look where you want to go, not where you're afraid of going. And press Q to roll. An arrow can't hit what's upside down."] },
    { ask: "Who's the best flier in the school?", answer: ["Whoever turns up in the rain."] },
  ],
  dobby: [
    { ask: "What's for dinner?", answer: ["Everything! And then pudding! And then, if nobody is looking, more pudding!"] },
    { ask: "How many socks do you have?", answer: ["Eleven! Dobby wears four on Mondays. It is a very warm Monday."] },
  ],
  mcgonagall: [
    { ask: "How do I get into your good books?", answer: ["Be on time, be prepared, and if something is on fire, tell me BEFORE I smell it."] },
    { ask: "Which trial should I start with?", answer: ["The first. They are numbered. I had hoped that would help."] },
  ],
  dumbledore: [
    { ask: "Do you have any advice?", answer: ["When somebody asks you for a small favor, say yes. It is astonishing where small favors lead."] },
    { ask: "What's the password to your office?", answer: ["Something sweet, and a little sour. I should never remember it otherwise."] },
  ],
  snape: [
    { ask: "Could you help me with a potion?", answer: ["I could."] },
    { ask: "Do you ever smile?", answer: ["Once. There were complaints."] },
  ],
  filch: [
    { ask: "Have you ever lost a key?", answer: ["Never! Two hundred and eleven of 'em, and I know every one by its squeak."] },
    { ask: "Can I help you clean?", answer: ["Help? You? What have you broken?"] },
  ],
  molly: [
    { ask: "It smells wonderful in here. What is it?", answer: ["Onion soup, dear, and a crumble behind it. Sit down before you fall down."] },
    { ask: "What do the twins get up to?", answer: ["If I knew that, I'd never sleep. Whatever they've offered you, don't eat it."] },
  ],
  nick: [
    { ask: "What's it like, being a ghost?", answer: ["Drafty. But one never has to queue, and one is never, ever late for dinner. One simply isn't served."] },
    { ask: "Do you miss anything?", answer: ["Toast. I walk through it sometimes. It isn't the same."] },
  ],
  harry: [
    { ask: "Do people stare at you a lot?", answer: ["All the time. I've started waving. It confuses them."] },
    { ask: "What do you do when it all gets too much?", answer: ["I take my broom and go round the towers till I'm too cold to think. It works for most things."] },
  ],
  ron: [
    { ask: "Are you any good at chess?", answer: ["It's the one thing I am good at. Want a game? I'll start without my queen."] },
    { ask: "Do you mind spiders?", answer: ["Mind them? I've got nothing against them. I'd just like them all to live in another country."] },
  ],
  hermione: [
    { ask: "Can I copy your homework?", answer: ["No. But I'll explain it to you, and then you'll wish you'd only asked to copy it."] },
    { ask: "How do you remember everything?", answer: ["I write it down, and then I teach it to somebody who didn't ask."] },
  ],
  neville: [
    { ask: "Are you feeling brave today?", answer: ["A bit. I said good morning to Professor Snape. From quite far away."] },
    { ask: "What do you like about plants?", answer: ["They take their time. Nobody ever tells a fern to hurry up."] },
  ],
  draco: [
    { ask: "Why are you always so rude?", answer: ["I'm not rude. I'm accurate."] },
    { ask: "What makes Slytherin so special?", answer: ["We've got a lake for a window. What have you got? Weather?"] },
  ],
};
