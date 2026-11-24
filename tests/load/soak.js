import { browse, profile } from './scenario.js'
export const options = profile([{duration:'2m',target:100},{duration:'30m',target:100},{duration:'2m',target:0}])
export default browse
