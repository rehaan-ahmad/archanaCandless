import { localConfig } from './runtime';
import { snapshot, restore } from './recovery';
localConfig();
process.umask(0o077);
const name = process.argv[2];
if (name && !/^snapshot-[a-zA-Z0-9]{6}$/.test(name)) throw Error('Use a local snapshot name.');
const source = name ? '.local/backups/' + name : await snapshot('.local');
console.log('Verified private backup', source, restore('.local', source));
