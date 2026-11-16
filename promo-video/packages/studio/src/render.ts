import { sealVisualTrack } from "@hypit/hypit/composition";
import { browserProgram } from "@hypit/hypit/hyperframes";
import { assertTemporalWindowFor } from "@hypit/hypit/temporal";
import type { Timeline } from "@hypit/hypit/timeline";
import type { CanvasSpace } from "@hypit/hypit/spatial";
import type { TemporalWindow } from "@hypit/hypit/temporal";

export type SceneOptions = { id: string };

export function renderStudio(timeline: Timeline, canvas: CanvasSpace, window: TemporalWindow, options: SceneOptions) {
  assertTemporalWindowFor(window, { subjectId: options.id, space: timeline });
  const program = browserProgram({
    html: `<div class="grain"></div><div class="spot"></div>
      <div class="top"><span class="onair"><i></i> ON AIR</span><span>THE MOMENT / 01</span></div>
      <div class="headline">When the question<br><em>lands.</em></div>
      <div class="studio">
        <div class="portrait maya"><div class="hair-back"></div><div class="neck"></div><div class="shirt"></div><div class="face"><div class="hair"></div><div class="eyes"><i></i><i></i></div><div class="nose"></div><div class="mouth"></div></div></div>
        <div class="portrait leo"><div class="hair-back"></div><div class="neck"></div><div class="shirt"></div><div class="face"><div class="hair"></div><div class="eyes"><i></i><i></i></div><div class="nose"></div><div class="mouth"></div></div></div>
        <div class="mic"><div class="mic-head"></div><div class="mic-stem"></div></div>
      </div>
      <div class="demo"><div class="demo-tag">ILLUSTRATIVE MOCKUP · DUMMY DATA</div>
        <div class="demo-window"><div class="window-top"><b>SmartyAI</b><span>Response Studio</span></div>
        <div class="demo-label">PREPARED ANSWER</div><div class="question">Tell me about a challenge you solved.</div>
        <div class="answer">“I broke the problem down, checked in with the team, and adjusted our plan.”</div>
        <div class="demo-bottom">Resume + job description context <span>Capture: off</span></div></div></div>
      <div class="name"></div><div class="lower"><div class="wave"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="caption"></div></div>
      <div class="foot">SMARTYAI <span>DESKTOP ASSISTANT</span></div>`,
    css: `:scope{background:#0b0b0a;color:#f5f0e6;font-family:Georgia,serif;overflow:hidden;isolation:isolate}
      *{box-sizing:border-box}.grain{position:absolute;inset:0;opacity:.12;background:repeating-linear-gradient(145deg,transparent 0 4px,#f5f0e6 5px 6px);pointer-events:none}
      .spot{position:absolute;width:700px;height:700px;top:90px;left:25px;border-radius:50%;background:radial-gradient(circle,#473a26 0%,#151411 48%,transparent 72%)}
      .top{position:absolute;top:64px;left:54px;right:54px;display:flex;justify-content:space-between;align-items:center;font:700 20px Arial,sans-serif;letter-spacing:2px;color:#f2d6ac}
      .onair{display:flex;align-items:center;gap:12px}.onair i{display:block;width:14px;height:14px;border-radius:50%;background:#ff9b67;box-shadow:0 0 0 7px #ff9b6740}
      .headline{position:absolute;top:170px;left:58px;font-size:61px;line-height:1.05;letter-spacing:0}.headline em{color:#ffae55}
      .studio{position:absolute;top:345px;left:0;width:720px;height:555px;transition:opacity .25s}
      .portrait{position:absolute;top:30px;left:118px;width:450px;height:505px;transform-origin:50% 90%}
      .portrait .hair-back{position:absolute;top:8px;left:89px;width:270px;height:330px;border-radius:47% 47% 35% 35%;background:#29252a}
      .portrait .neck{position:absolute;top:284px;left:172px;width:106px;height:110px;background:#c77b5b;border-radius:30px}
      .portrait .shirt{position:absolute;top:350px;left:18px;width:415px;height:220px;background:#e89862;border-radius:48% 48% 8% 8%;box-shadow:inset 0 24px #a95243}
      .portrait .face{position:absolute;top:28px;left:104px;width:240px;height:322px;border-radius:43% 43% 45% 45%;background:#e2a37c;box-shadow:inset -22px -9px #c88464}
      .portrait .hair{position:absolute;top:-18px;left:-8px;width:260px;height:107px;border-radius:55% 45% 50% 25%;background:#29252a;transform:rotate(-8deg)}
      .eyes{position:absolute;top:158px;left:54px;width:132px;display:flex;justify-content:space-between}.eyes i{width:12px;height:15px;background:#26232a;border-radius:50%}
      .nose{position:absolute;top:171px;left:116px;width:15px;height:50px;border-right:4px solid #ae684f;border-bottom:4px solid #ae684f;border-radius:0 0 12px 0}
      .mouth{position:absolute;top:242px;left:92px;width:65px;height:10px;border-bottom:5px solid #803e3d;border-radius:50%;transform-origin:center top}
      .leo .hair-back{background:#34333a;height:165px}.leo .hair{background:#34333a;height:85px;transform:rotate(5deg)}
      .leo .face{background:#bb795e;box-shadow:inset -22px -9px #a66350}.leo .neck{background:#995c4a}.leo .shirt{background:#84aca0;box-shadow:inset 0 24px #436d70}
      .mic{position:absolute;top:255px;left:494px;transform:rotate(-25deg);transform-origin:0 70px}.mic-head{width:66px;height:96px;border-radius:38px;background:repeating-linear-gradient(0deg,#1e2930 0 9px,#657f83 10px 13px);border:6px solid #1e2930}.mic-stem{width:9px;height:180px;margin-left:29px;background:#d8ad85}
      .demo{position:absolute;top:368px;left:54px;right:54px;opacity:0;transition:opacity .2s}.demo-tag{font:700 17px Arial,sans-serif;letter-spacing:1px;color:#ffc38d;margin-bottom:16px}
      .demo-window{height:476px;background:#192d31;border:2px solid #8da8a1;border-radius:8px;box-shadow:14px 18px 0 #061b20;padding:27px}
      .window-top{font:20px Arial,sans-serif;display:flex;justify-content:space-between;border-bottom:1px solid #6a8988;padding-bottom:24px}.window-top b{color:#ffae55}
      .demo-label{font:700 17px Arial,sans-serif;letter-spacing:2px;color:#ffc38d;margin-top:33px}.question{font:29px Arial,sans-serif;line-height:1.2;margin-top:13px}
      .answer{font:25px Arial,sans-serif;line-height:1.32;background:#2e4a4d;border-left:5px solid #ffae55;padding:20px;margin-top:20px}
      .demo-bottom{font:17px Arial,sans-serif;color:#d4ddd7;margin-top:22px;display:flex;justify-content:space-between}
      .name{position:absolute;top:876px;left:54px;color:#ffcf9f;font:700 21px Arial,sans-serif;letter-spacing:3px}
      .lower{position:absolute;top:931px;left:38px;right:38px;height:214px;background:#071f24;border-top:3px solid #ffae55;padding:26px 24px;border-radius:4px}
      .wave{display:flex;align-items:center;gap:8px;height:28px}.wave i{width:6px;height:10px;border-radius:5px;background:#ffae55}
      .caption{font:700 38px/1.22 Arial,sans-serif;letter-spacing:0;margin-top:14px;max-width:585px}
      .foot{position:absolute;bottom:47px;left:55px;right:55px;display:flex;justify-content:space-between;font:700 22px Arial,sans-serif;letter-spacing:2px}.foot span{font-size:17px;color:#9db3aa}`,
    data: { first: 9, second: 76, demo: 146, firstEnd: 66, secondEnd: 193 },
    setup: `const maya=root.querySelector('.maya'),leo=root.querySelector('.leo'),studio=root.querySelector('.studio'),demo=root.querySelector('.demo'),caption=root.querySelector('.caption'),name=root.querySelector('.name'),bars=[...root.querySelectorAll('.wave i')];
      return frame=>{const active=frame<data.second?'maya':'leo',showDemo=frame>=data.demo;
        maya.style.display=active==='maya'?'block':'none';leo.style.display=active==='leo'?'block':'none';
        studio.style.opacity=showDemo?'0':'1';demo.style.opacity=showDemo?'1':'0';
        name.textContent=showDemo?'PRODUCT / MOCKUP':active==='maya'?'MAYA / HOST':'LEO / HOST';
        const speaking=active==='maya'?frame>=data.first&&frame<data.firstEnd:frame>=data.second&&frame<data.secondEnd;
        const mouth=root.querySelector('.'+active+' .mouth');mouth.style.height=speaking?(11+Math.abs(Math.sin(frame*.65))*17)+'px':'10px';
        const person=root.querySelector('.'+active);person.style.transform='translateY('+(speaking?Math.sin(frame*.15)*4:0)+'px)';
        bars.forEach((bar,i)=>bar.style.height=(speaking?8+Math.abs(Math.sin(frame*.35+i*1.7))*19:7)+'px');
        caption.textContent=frame<data.first?'':frame<data.firstEnd?'An interview question catches you off guard?':frame<data.second?'':frame<data.secondEnd?'SmartyAI keeps your approved answers close, in a compact desktop overlay.':'';
      };`,
  });
  return sealVisualTrack({ id: options.id, programSpaceId: timeline.id, visualIr: "hypit.visual-ir@1",
    presents: [{ id: options.id, span: window.span, stacking: { order: 0, tieBreak: options.id },
      elements: [{ id: "stage", kind: "program", order: 0, program,
        style: [{ name: "position", value: "absolute" }, { name: "inset", value: 0 },
          { name: "width", value: `${canvas.widthPx}px` }, { name: "height", value: `${canvas.heightPx}px` }] }] }] });
}