import { browse, profile } from './scenario.js'
export const options = profile([{duration:'1m',target:50},{duration:'30s',target:250},{duration:'1m',target:250},{duration:'1m',target:0}])
export default browse
