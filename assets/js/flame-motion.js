/* Draw light on a transparent layer in the plate's coordinates. The painting stays intact. */
(() => {
  'use strict';
  const tau = Math.PI * 2;
  const spectrum = ['#ff9452','#ffe177','#7dfde5','#96bbff','#d9a5ff','#ff8095'];
  const fract = n => n - Math.floor(n);
  const seed = i => fract(Math.sin(i * 73.12 + 10.3) * 17452.81);

  function glow(ctx, x, y, radius, color, opacity) {
    const halo = ctx.createRadialGradient(x,y,0,x,y,radius);
    halo.addColorStop(0,color);
    halo.addColorStop(1,color + '00');
    ctx.fillStyle = halo;
    ctx.globalAlpha = opacity;
    ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
  }

  // Advect a tapered ribbon upward. Each tip lags the base and curls in a separate eddy.
  function wisp(ctx, i, phase, color) {
    const dx = seed(i)*2-1;
    const x = 697 + dx*108, y = 314 + seed(i+8)*63;
    const wave = tau * (phase*3 + seed(i+16));
    const height = (115 + 125*seed(i+12) + 38*Math.sin(wave)) * (1-.42*Math.abs(dx));
    const width = 10 + seed(i+7)*13;
    const gradient = ctx.createLinearGradient(x,y,x,y-height);
    gradient.addColorStop(0, color+'00');
    gradient.addColorStop(.38, color);
    gradient.addColorStop(.73, '#fffbe4');
    gradient.addColorStop(1, color+'00');
    ctx.fillStyle = gradient;
    ctx.globalAlpha = .12 + .07*Math.sin(wave);
    ctx.beginPath();
    for (const side of [-1,1]) {
      for (let j=0; j<=24; j++) {
        const t = side < 0 ? j/24 : 1-j/24;
        const drift = Math.sin(wave*2 - 8*t)*22 + Math.sin(wave - 4*t)*15;
        const bend = t*(drift + dx*18) + Math.sin(wave*3 - 14*t)*5;
        const edge = side*width*(1-t)*(.72+.28*Math.sin(wave-10*t));
        ctx.lineTo(x+bend+edge,y-height*t);
      }
    }
    ctx.closePath();
    ctx.fill();
  }
  function converge(ctx, i, phase, dark) {
    const t = fract(phase*(2+i%3) + seed(i)), radius = 310*(1-t*t);
    const angle = tau*seed(i+31) + (dark ? 3.6 : -1.1)*t*t;
    const color = dark ? '#140d22' : spectrum[i%spectrum.length];
    const x = 697 + radius*Math.cos(angle), y = 300 + .82*radius*Math.sin(angle);
    ctx.globalAlpha = .85*Math.sin(Math.PI*t);
    ctx.strokeStyle = dark ? '#b195de' : color;
    ctx.lineWidth = dark ? 1 : 1.8;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x,y, dark ? 5 : 3, dark ? 3 : 1.7,angle-t,0,tau);
    ctx.fill();
    if (dark) ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x,y);
    for (let n=1;n<=6;n++) {
      const tail = t-n*.007, a = tau*seed(i+31) + (dark ? 3.6 : -1.1)*tail*tail;
      ctx.lineTo(697 + 310*(1-tail*tail)*Math.cos(a),300 + 254*(1-tail*tail)*Math.sin(a));
    }
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  function drift(ctx, i, phase, effect, tint) {
    const petal = effect === 'lotus', crystal = effect === 'frost';
    const t = fract(phase*(petal ? 1 : 1+i%3) + seed(i));
    const sway = tau*(t+seed(i+18));
    const x = 694 + (seed(i+5)-.5)*415 + Math.sin(sway)*32;
    const y = 490 - t*(325+seed(i+21)*210);
    const size = .75 + seed(i+9)*1.75;
    const color = effect === 'jade' ? '#56ffca' : tint;
    if (!petal && !crystal) glow(ctx,x,y,6*size,color,.46*Math.sin(Math.PI*t));
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(sway + (petal ? Math.sin(2*sway) : 0));
    ctx.globalAlpha = .94*Math.sin(Math.PI*t);
    ctx.fillStyle = petal ? '#fff9e9' : crystal ? '#d9f4ff' : i%3 ? color : '#fffde2';
    ctx.beginPath();
    if (petal) {
      ctx.scale(.55+.35*Math.cos(sway*3),1);
      ctx.moveTo(0,-6*size);
      ctx.bezierCurveTo(8*size,-2*size,5*size,5*size,0,6*size);
      ctx.bezierCurveTo(-5*size,5*size,-4*size,-4*size,0,-6*size);
      ctx.strokeStyle = '#ffd2cd';
      ctx.stroke();
    } else if (crystal) {
      ctx.moveTo(0,-5*size);
      ctx.lineTo(2*size,0);
      ctx.lineTo(0,5*size);
      ctx.lineTo(-2*size,0);
    } else ctx.ellipse(0,0,size,size*1.65,0,0,tau);
    ctx.fill();
    ctx.restore();
  }

  // Rows of aligned stills share one download. Destination is in 900 × 600 painting coordinates.
  const sequences = {
    19: {src:'assets/images/flames/motion/jade.webp', count:16, columns:4, cycles:1, box:[484,0,408,304]}
  };
  function paintSequence(ctx, image, strip, phase) {
    const {columns,count,cycles,box} = strip;
    const w = image.naturalWidth / columns, h = image.naturalHeight / Math.ceil(count/columns);
    const position = fract(phase * cycles) * count, first = Math.floor(position);
    // Periodic cubic B-spline: the 16 samples control light, never the painted outline.
    // Weights sum to one, including across the seam, with continuous velocity and acceleration.
    const t = fract(position), u = 1-t;
    const weights = [u*u*u, 4-6*t*t+3*t*t*t, 4-6*u*u+3*u*u*u, t*t*t];
    ctx.globalCompositeOperation = 'lighter';
    for (let k=0;k<4;k++) {
      const index = (first+k-1+count)%count;
      ctx.globalAlpha = weights[k]/6;
      ctx.drawImage(image,index%columns*w,Math.floor(index/columns)*h,w,h,...box);
    }
  }

  // Advect luminous streaks along the original plume. More lateral drift at the tip,
  // less at the lotus. All harmonics close on the six-second boundary.
  function jadeFire(ctx, phase) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const time = phase*tau;
    for (let i=0;i<10;i++) {
      const side = seed(i+23)*2-1;
      const offset = tau*seed(i+2);
      const pulse = Math.sin(time*(3+i%3)+offset);
      const base = 260-24*seed(i+4);
      const height = (201-63*Math.abs(side)+21*pulse+14*Math.sin(2*time+offset));
      const paint = ctx.createLinearGradient(0,base,0,base-height);
      paint.addColorStop(0,'#22d9b000');
      paint.addColorStop(.36,'#24eeb8');
      paint.addColorStop(.78,'#89ffde');
      paint.addColorStop(1,'#52fbd200');
      ctx.fillStyle = paint;
      ctx.globalAlpha = .105+.046*Math.sin(4*time+offset);
      ctx.beginPath();
      for (const edge of [-1,1]) {
        for (let k=0;k<=36;k++) {
          const h = edge < 0 ? k/36 : 1-k/36;
          const y = base-height*h;
          const flow = time*(4+i%2)-h*8+offset;
          const spine = 696 + 19*Math.sin((y-146)*-.039);
          const drift = 23*Math.sin(time-.8*h)+10*Math.sin(flow)+5*Math.sin(flow*2);
          const x = spine+side*(58-29*h)+h*drift;
          const radius = (1-h)*(6+9*seed(i+6))*(1+.31*Math.sin(flow));
          ctx.lineTo(x+edge*radius,y);
        }
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  function draw(ctx, effect, tint, phase, image, strip) {
    ctx.clearRect(0,0,900,600);
    const keyed = image?.complete && image.naturalWidth > 0;
    if (keyed) {
      paintSequence(ctx,image,strip,phase);
      if (effect === 'jade') jadeFire(ctx,phase);
    }
    const pulse = Math.sin(phase*tau*3);
    const dark = effect === 'void', many = effect === 'spectrum';
    ctx.globalCompositeOperation = dark ? 'source-over' : 'lighter';
    if (dark) {
      glow(ctx,697,300,155+12*pulse,'#080211',.76);
    } else {
      glow(ctx,697,315,215+22*pulse,tint,keyed ? .035+.015*pulse : .1+.045*pulse);
      if (effect === 'lotus') {
        for (let i=0;i<3;i++) {
          glow(ctx,620+i*95+42*Math.sin(phase*tau+i),368+32*Math.cos(phase*tau+i*2),124,'#fff3ef',.13);
        }
      }
      // Use the generic plume only when the dedicated light layer is unavailable.
      if (!keyed) for (let i=0;i<12;i++) wisp(ctx,i,phase,many ? spectrum[i%6] : tint);
    }
    if (dark || many) {
      for (let i=0;i<48;i++) converge(ctx,i,phase,dark);
    } else {
      const count = effect === 'lotus' ? 19 : effect === 'frost' ? 26 : effect === 'jade' ? 24 : 55;
      for (let i=0;i<count;i++) drift(ctx,i,phase,effect,tint);
    }
  }

  // Tied to the mounted plate, including when another ranking replaces its entire host.
  class FlameLight extends HTMLElement {
    connectedCallback() {
      const effect = this.getAttribute('effect'), tint = this.getAttribute('tint');
      const strip = sequences[this.getAttribute('rank')];
      let image;
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 600;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      this.replaceChildren(canvas);
      let visible = false, frame = 0, last = 0;
      const reduced = matchMedia('(prefers-reduced-motion: reduce)');
      const paint = now => {
        if (now-last >= 1000/30 - 1) {
          draw(ctx,effect,tint,(now%6000)/6000,image,strip);
          last = now;
        }
        frame = requestAnimationFrame(paint);
      };
      const sync = () => {
        if (!this.isConnected || !visible || document.hidden || reduced.matches) {
          cancelAnimationFrame(frame);
          frame = 0;
        } else if (!frame) {
          if (strip && !image) {
            image = new Image();
            image.decoding = 'async';
            image.src = strip.src;
          }
          frame = requestAnimationFrame(paint);
        }
      };
      const observer = new IntersectionObserver(entries => {
        visible = entries.at(-1).isIntersecting;
        sync();
      });
      observer.observe(this);
      reduced.addEventListener('change',sync);
      document.addEventListener('visibilitychange',sync);
      this.stop = () => {
        observer.disconnect();
        reduced.removeEventListener('change',sync);
        document.removeEventListener('visibilitychange',sync);
        cancelAnimationFrame(frame);
      };
    }
    disconnectedCallback() { this.stop?.(); }
  }
  customElements.define('flame-light',FlameLight);
})();
