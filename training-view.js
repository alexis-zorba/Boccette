'use strict';

// Same camera basis as Arcade Battle. Distances and hit tests stay in table units.
const trainingCamera = { mode: 'front', angle: 0, ruler: false };

class TrainingTableView {
    constructor(canvas, portrait) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.portrait = portrait;
    }

    prepare(width, height) {
        this.w = width;
        this.h = height;
        this.flat = trainingCamera.mode === 'top';
        const front = trainingCamera.mode === 'front';
        const yaw = front ? 0 : trainingCamera.angle * Math.PI / 180;
        this.cos = Math.cos(yaw);
        this.sin = Math.sin(yaw);
        this.el = front ? .61 : .92;
        this.se = Math.sin(this.el);
        this.ce = Math.cos(this.el);
        this.distance = Math.hypot(width, height) * (front ? 1.18 : 1.6);
        const bounds = [];
        for (const x of [-35, width+35]) for (const y of [-35,height+35])
            for (const z of [-32,18]) bounds.push(this.raw(x,y,z));
        this.left = Math.min(...bounds.map(p => p.x)) - 12;
        this.top = Math.min(...bounds.map(p => p.y)) - 12;
        const cw = Math.ceil(Math.max(...bounds.map(p => p.x)) - this.left + 12);
        const ch = Math.ceil(Math.max(...bounds.map(p => p.y)) - this.top + 12);
        if (this.canvas.width !== cw) this.canvas.width = cw;
        if (this.canvas.height !== ch) this.canvas.height = ch;
        this.canvas.classList.toggle('vertical', this.flat && this.portrait());
    }

    raw(x,y,z=0) {
        if (this.flat) return this.portrait() ? {x:this.h-y,y:x,scale:1} : {x,y,scale:1};
        const dx = x-this.w/2, dy = y-this.h/2;
        const along = dx*this.cos + dy*this.sin;
        const scale = this.distance/(this.distance-along*this.ce-z*this.se);
        return {x:(dx*this.sin-dy*this.cos)*scale,y:(along*this.se-z*this.ce)*scale,scale};
    }

    project(x,y,z=0) {
        const p = this.raw(x,y,z);
        return {x:p.x-this.left, y:p.y-this.top, scale:p.scale};
    }

    pick(event) {
        const box = this.canvas.getBoundingClientRect();
        const u = (event.clientX-box.left)*this.canvas.width/box.width + this.left;
        const v = (event.clientY-box.top)*this.canvas.height/box.height + this.top;
        if (this.flat) return this.portrait() ? {x:v,y:this.h-u} : {x:u,y:v};
        const along = v/(this.se+v*this.ce/this.distance);
        const side = u*(1-along*this.ce/this.distance);
        return {x:this.w/2+along*this.cos+side*this.sin, y:this.h/2+along*this.sin-side*this.cos};
    }

    polygon(vertices, fill) {
        const c = this.ctx;
        c.beginPath();
        for (const [x,y,z] of vertices) { const p=this.project(x,y,z); c.lineTo(p.x,p.y); }
        c.closePath(); c.fillStyle=fill; c.fill();
    }

    line(points,color,weight,dash=[]) {
        const c=this.ctx;
        c.beginPath();
        for(const {x,y} of points){const p=this.project(x,y);c.lineTo(p.x,p.y);}
        c.strokeStyle=color;c.lineWidth=weight;c.setLineDash(dash);c.stroke();c.setLineDash([]);
    }

    label(text,x,y,color,size=21,z=0) {
        const p=this.project(x,y,z), c=this.ctx;
        c.font='700 '+Math.round(size*p.scale)+'px system-ui';
        c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.fillText(text,p.x,p.y);
    }

    disc(x,y,r,color,outline=false) {
        const p=this.project(x,y),c=this.ctx;
        c.beginPath();c.arc(p.x,p.y,r*p.scale,0,Math.PI*2);
        if(outline){c.strokeStyle=color;c.lineWidth=3*p.scale;c.stroke();}
        else {c.fillStyle=color;c.fill();}
    }

    ball(x,y,r,color) {
        const p=this.project(x,y,this.flat?0:r),c=this.ctx;
        const size=r*p.scale;
        const g=c.createRadialGradient(p.x-size*.35,p.y-size*.4,size*.03,p.x,p.y,size);
        g.addColorStop(0,'#fff9e9');g.addColorStop(.38,color);g.addColorStop(1,color);
        c.beginPath();c.arc(p.x,p.y,size,0,Math.PI*2);c.fillStyle=g;c.fill();
        c.strokeStyle='rgba(0,0,0,.32)';c.lineWidth=1.5*p.scale;c.stroke();
    }

    pin(pin,color) {
        const base=this.project(pin.x,pin.y), top=this.project(pin.x,pin.y,9), c=this.ctx;
        if(this.flat){this.disc(pin.x,pin.y,3.5,color);return;}
        c.beginPath();c.moveTo(base.x,base.y);c.lineTo(top.x,top.y);
        c.lineCap='round';c.lineWidth=5*base.scale;c.strokeStyle=color;c.stroke();c.lineCap='butt';
    }

    board(width,height,radius) {
        this.prepare(width,height);
        const c=this.ctx;
        c.clearRect(0,0,this.canvas.width,this.canvas.height);
        const rect=(pad,z)=>[[-pad,-pad,z],[width+pad,-pad,z],[width+pad,height+pad,z],[-pad,height+pad,z]];
        const rail=rect(21,6), base=rect(21,-26);
        if(!this.flat){
            for(let i=0;i<4;i++){const j=(i+1)%4;this.polygon([rail[i],rail[j],base[j],base[i]],'#694431');}
        }
        this.polygon(rail,'#a47952');
        this.polygon(rect(6,5),'#437a62');
        this.polygon(rect(0,0),'#245b43');
        this.line([{x:width/2,y:0},{x:width/2,y:height}],'#79a38e',1.8,[9,8]);
        this.line([{x:width+4,y:0},{x:width+4,y:height}],'#8ab993',5);
        const diamond=(x,y,n)=>{
            const r=n%2?4:5;
            this.polygon([[x-r,y,7],[x,y-r,7],[x+r,y,7],[x,y+r,7]],n%2?'#b3bec5':'#ffd077');
        };
        for(let i=0;i<=8;i++){
            const x=radius+i*(width-2*radius)/8;
            diamond(x,-14,i);diamond(x,height+14,i);
        }
        for(let i=0;i<=4;i++){
            const y=radius+i*(height-2*radius)/4;
            diamond(-14,y,i);diamond(width+14,y,i);
        }
        if(trainingCamera.ruler){
            for(let v=120;v>=40;v-=5){
                const x=width-radius-(v-40)*(width-2*radius)/80;
                this.label(v,Math.max(20,Math.min(width-20,x)),19,v%20?'#dce4e5':'#ffdc88',20);
            }
            for(let v=35;v>=0;v-=5){
                const y=height-radius-v*(height-2*radius)/40;
                this.label(v,width-20,Math.min(height-19,y),v%20?'#dce4e5':'#ffdc88',20);
            }
        }
    }
}

function showTrainingResult({label,title,detail,points,total,red='Rosso',button='Rivedi il tavolo',resume}) {
    const el=id=>document.getElementById(id);
    const dialog=el('shot-dialog');
    el('shot-caption').textContent=label;
    el('shot-title').textContent=title;
    el('shot-detail').textContent=detail;
    el('shot-points').hidden=!points;
    if(points){
        el('shot-red-label').textContent=red;
        el('shot-white-gain').textContent='+'+points.white;
        el('shot-red-gain').textContent='+'+points.red;
        el('shot-total').hidden=!total;
        if(total){el('shot-white-total').textContent=total.white;el('shot-red-total').textContent=total.red;}
    }
    el('shot-continue').textContent=button;
    dialog.onclose=()=>{dialog.onclose=null;resume?.();};
    dialog.showModal();
}
