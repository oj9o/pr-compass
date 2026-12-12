'use strict';
const fs=require('node:fs');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const html=read('page.html').replace('/*STYLE*/',()=>read('styles.css'))
 .replace('/*CORE*/',()=>read('core.js')).replace('/*UI*/',()=>read('app.js'))
 .replace('/*DATA*/',()=>JSON.stringify(JSON.parse(read('snapshot.json'))).replace(/</g,'\\u003c'));
fs.writeFileSync(__dirname+'/index.html',html);
