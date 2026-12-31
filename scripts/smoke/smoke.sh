#!/usr/bin/env bash
# Smoke test on an emulator: the title (the surface), the mine, digging down a shaft and a
# run deeper, flying up a few cells, back to the surface, selling and refuelling, the
# workshop and the museum, back to the title.
PKG=com.anuragstpl.deepdig
source "$(dirname "$0")/${SMOKE_HEAD:-head.sh}"
shot 01-title
connect
js "JSON.stringify({banner: getComputedStyle(document.documentElement).getPropertyValue('--banner'), top: getComputedStyle(document.documentElement).getPropertyValue('--top'), text: __g.text().slice(0,60), gl: !!document.createElement('canvas').getContext('webgl2')})"
js "(async()=>{ __g.go.mine(); await new Promise(r=>setTimeout(r,3000)); return __g.text().slice(0,120) })()"
shot 02-surface
js "__g.dig(['down','down','down','left','left','down','down','down','down','right','down','down','down'])"
shot 03-shaft
js "__g.run(60)"
shot 04-deep
js "(async()=>{ for(let i=0;i<3;i++){ await __mine.act('up'); } return JSON.stringify([__mine.state.row, __mine.state.hull]) })()"
js "__g.up()"
js "(async()=>{ await new Promise(r=>setTimeout(r,1500)); const p=__mine.sell(); await new Promise(r=>setTimeout(r,1500)); const b=document.querySelector('.sheet-wrap .btn:last-child'); if(b) b.click(); await p; await __mine.service('refuel'); return __g.text().slice(0,160) })()"
shot 05-sold
js "(async()=>{ __g.go.workshop(); await new Promise(r=>setTimeout(r,1500)); return __g.text().slice(0,160) })()"
shot 06-workshop
js "(async()=>{ __g.go.title(); await new Promise(r=>setTimeout(r,3000)); return __g.core('state',{now:Date.now()})})()"
shot 07-title
finish
