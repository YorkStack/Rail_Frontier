import {test} from 'node:test';
import {followTheAdviser} from './freight-regions-run.js';

test('rhine: the adviser offers freight on the beginner\'s network; following it for two years earns, pays the wagons back, keeps to the forecast and makes steel',()=>followTheAdviser('rhine'));
