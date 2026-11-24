import bannerMedicalHero from '../assets/images/banner_medical_hero_1795519341446.jpg';
import bannerRadiologyScan from '../assets/images/banner_radiology_scan_1795519342972.jpg';
import bannerMedtechLab from '../assets/images/banner_medtech_lab_1795519342778.jpg';

export type ImageBannerPresetKey = 'medical' | 'radiology' | 'modern';

export const BANNER_IMAGE_PRESETS: Record<
  ImageBannerPresetKey,
  {
    src: string;
    alt: string;
    scrimGradient: string;
    fallbackBg: string;
  }
> = {
  medical: {
    src: bannerMedicalHero,
    alt: 'Không gian Khoa Cận Lâm Sàng với hệ thống siêu âm và nội soi hiện đại',
    scrimGradient:
      'linear-gradient(95deg, rgba(6, 28, 36, 0.90) 0%, rgba(10, 46, 56, 0.70) 48%, rgba(10, 46, 56, 0.22) 100%)',
    fallbackBg: 'linear-gradient(135deg, #062832 0%, #0d9488 55%, #0f766e 100%)',
  },
  radiology: {
    src: bannerRadiologyScan,
    alt: 'Phòng Chẩn đoán hình ảnh CT và MRI công nghệ cao',
    scrimGradient:
      'linear-gradient(95deg, rgba(8, 13, 36, 0.92) 0%, rgba(15, 23, 42, 0.72) 50%, rgba(15, 23, 42, 0.22) 100%)',
    fallbackBg: 'linear-gradient(135deg, #090d24 0%, #1e1b4b 50%, #0891b2 100%)',
  },
  modern: {
    src: bannerMedtechLab,
    alt: 'Phòng Xét nghiệm sinh hóa và Giải phẫu bệnh hiện đại',
    scrimGradient:
      'linear-gradient(95deg, rgba(7, 19, 32, 0.92) 0%, rgba(12, 34, 48, 0.72) 48%, rgba(12, 34, 48, 0.22) 100%)',
    fallbackBg: 'linear-gradient(135deg, #071320 0%, #0f293a 55%, #065f46 100%)',
  },
};

export function getBannerImagePreset(preset?: string) {
  if (preset === 'medical' || preset === 'radiology' || preset === 'modern') {
    return BANNER_IMAGE_PRESETS[preset];
  }
  return null;
}
