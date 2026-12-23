const fs=require('fs'),read=p=>fs.readFileSync(p,'utf8')
function build(file,define={}){return require('esbuild').buildSync({entryPoints:[file],external:['fs'],bundle:true,minify:true,write:false,target:'es2021',define}).outputFiles[0].text}
let src=build('program.js',{WORKER_JS:JSON.stringify(build('isolate.js'))})
let notes=['three','quickjs-emscripten-core','@jitl/quickjs-singlefile-cjs-release-sync'].map(n=>read('node_modules/'+n+'/LICENSE')).join('\n')
fs.writeFileSync('../outputs/Studio.html',read('studio.html').replace('</html>',()=>'<script>/*'+notes.replaceAll('*/','* /')+'*/\n'+src.replaceAll('</script','<\\/script')+'</script></html>'))

