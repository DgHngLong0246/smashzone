import { browse, profile } from './scenario.js'
export const options = profile([{duration:'2m',target:100},{duration:'5m',target:100},{duration:'1m',target:0}])
export default browse
