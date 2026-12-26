import { monsterName } from './goods';
import { goalReached, plural, type Progress } from './progress';

/** What a pet can say right now. The first ones are about today, the others always fit. */
export function petTalk(p: Progress, hour: number): string[] {
  const now: string[] = [];
  if (p.finished === 0) now.push(hour < 12 ? 'Good morning! What do we do first?' : 'One small task? I believe in you!');
  else if (goalReached(p)) now.push("We reached today's goal!", `${plural(p.finished, 'task')} today. I'm so proud!`);
  else now.push(`${plural(p.finished, 'task')} done. More?`, `${plural((p.goal ?? 1) - p.finished, 'more task')} to today's goal!`);
  if (p.monster?.beaten) now.push(`${monsterName(p.monster.kind)} ran away from us!`);
  else if (p.monster && p.monster.hit >= p.monster.hp / 2) now.push(`${monsterName(p.monster.kind)} looks tired!`);
  if (p.streak >= 3) now.push(`${plural(p.streak, 'day')} in a row. Wow!`);
  if (hour >= 22 || hour < 5) now.push('Yawn... So late already?');
  return [...now, 'That tickles!', 'Look what I can do!', 'I like it here.', 'You are my favorite person.', 'Boop!'];
}
