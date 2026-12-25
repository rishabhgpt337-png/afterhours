import {createHash} from 'node:crypto'

// An account locator for a supervised check. Never accept it as evidence.
export function reviewReference(id:string, now=Date.now()){
  return createHash('sha256').update(id+':'+Math.floor(now/300000)).digest('hex').slice(0,12).toUpperCase()
}
