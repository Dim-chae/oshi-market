type PostcodeResult = { address: string; zonecode: string };
type PostcodeConstructor = new (options: {
  oncomplete: (result: PostcodeResult) => void;
  width: string;
  height: number;
}) => { embed: (element: HTMLElement) => void };

declare global {
  interface Window { kakao?: { Postcode: PostcodeConstructor } }
}

let pending: Promise<PostcodeConstructor> | undefined;

export function loadPostcode(): Promise<PostcodeConstructor> {
  if (window.kakao?.Postcode) return Promise.resolve(window.kakao.Postcode);
  if (pending) return pending;
  pending = new Promise<PostcodeConstructor>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      pending = undefined;
      reject(new Error("postcode unavailable"));
    };
    const timer = setTimeout(fail, 10000);
    script.src = "https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";
    script.onload = () => {
      clearTimeout(timer);
      if (window.kakao?.Postcode) resolve(window.kakao.Postcode);
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return pending;
}
