import { comparePages } from './image'

self.onmessage = (e: MessageEvent<Parameters<typeof comparePages>>) => self.postMessage(comparePages(...e.data))
