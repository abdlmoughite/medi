import {defineConfig} from 'vite'
export default defineConfig({
  build:{
    rollupOptions:{
      onwarn(warning,warn){
        if(warning.code==='MODULE_LEVEL_DIRECTIVE'&&warning.id?.includes('node_modules/framer-motion/'))return
        warn(warning)
      },
      output:{
        manualChunks(id){
          if(/node_modules\/(react|react-dom|scheduler)\//.test(id))return 'react-runtime'
          if(/node_modules\/(recharts|recharts-scale|victory-vendor|d3-[^/]+|decimal\.js-light|lodash)\//.test(id))return 'charts'
          if(/node_modules\/(framer-motion|motion-dom|motion-utils)\//.test(id))return 'motion'
        }
      }
    }
  }
})
