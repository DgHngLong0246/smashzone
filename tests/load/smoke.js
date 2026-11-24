import { browse, profile } from './scenario.js'
export const options = profile([{duration:'30s',target:10},{duration:'1m',target:10},{duration:'30s',target:0}])
export default browse
