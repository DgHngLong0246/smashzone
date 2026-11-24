import { browse, profile } from './scenario.js'
export const options = profile([{duration:'2m',target:100},{duration:'3m',target:250},{duration:'3m',target:500},{duration:'5m',target:1000},{duration:'2m',target:0}])
export default browse
