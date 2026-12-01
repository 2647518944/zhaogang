export const AMAP_KEY = '7890399e162ed7158e1ef1d8f7c86160';

declare global {
  interface Window {
    AMap: any;
  }
}

let amapPromise: Promise<any> | null = null;
let amapNamespace: any = null;

/** 单例加载高德地图及地理编码插件，后台上传与首页地图共用。 */
export const loadAMap = (): Promise<any> => {
  if (amapNamespace) return Promise.resolve(amapNamespace);
  if (window.AMap) {
    amapNamespace = window.AMap;
    return Promise.resolve(amapNamespace);
  }
  if (amapPromise) return amapPromise;

  amapPromise = new Promise((resolve, reject) => {
    if (!AMAP_KEY) {
      reject(new Error('缺少高德地图 Key'));
      return;
    }
    const script = document.createElement('script');
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${AMAP_KEY}&plugin=AMap.Scale,AMap.ControlBar,AMap.Geocoder`;
    script.async = true;
    script.onload = () => {
      amapNamespace = window.AMap;
      resolve(amapNamespace);
    };
    script.onerror = () => {
      script.remove();
      amapPromise = null;
      reject(new Error('高德地图加载失败'));
    };
    document.head.appendChild(script);
  });

  return amapPromise;
};

export interface GeocodedPoint {
  latitude: number;
  longitude: number;
}

/** 将后台填写的拍摄地址转换为首页地图所需的经纬度。 */
export const geocodeAddress = async (
  address: string,
): Promise<GeocodedPoint> => {
  const AMap = await loadAMap();
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('地址定位超时'));
    }, 12_000);

    const geocoder = new AMap.Geocoder();
    geocoder.getLocation(address, (status: string, result: any) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      const location = result?.geocodes?.[0]?.location;
      if (status === 'complete' && location) {
        resolve({
          latitude: Number(location.lat),
          longitude: Number(location.lng),
        });
      } else {
        reject(new Error('未找到该地址对应的地理位置'));
      }
    });
  });
};
