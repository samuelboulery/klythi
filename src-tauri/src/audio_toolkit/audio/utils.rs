use anyhow::Result;
use hound::{WavReader, WavSpec, WavWriter};
use log::debug;
use std::path::Path;

/// Read a WAV file and return normalised f32 samples.
pub fn read_wav_samples<P: AsRef<Path>>(file_path: P) -> Result<Vec<f32>> {
    let bytes = std::fs::metadata(file_path.as_ref())?.len() as usize;
    let reader = WavReader::open(file_path.as_ref())?;
    // Sized once: a 2 h meeting track grown by doubling peaked near 800 MB.
    // The header's count is bounded by the file, which a crash can leave
    // shorter than its header says.
    let mut samples = Vec::with_capacity((reader.len() as usize).min(bytes / 2));
    for sample in reader.into_samples::<i16>() {
        samples.push(sample? as f32 / i16::MAX as f32);
    }
    Ok(samples)
}

/// Verify a WAV file by reading it back and checking the sample count.
pub fn verify_wav_file<P: AsRef<Path>>(file_path: P, expected_samples: usize) -> Result<()> {
    let reader = WavReader::open(file_path.as_ref())?;
    let actual_samples = reader.len() as usize;
    if actual_samples != expected_samples {
        anyhow::bail!(
            "WAV sample count mismatch: expected {}, got {}",
            expected_samples,
            actual_samples
        );
    }
    Ok(())
}

/// Save audio samples as a WAV file
pub fn save_wav_file<P: AsRef<Path>>(file_path: P, samples: &[f32]) -> Result<()> {
    let spec = WavSpec {
        channels: 1,
        sample_rate: 16000,
        bits_per_sample: 16,
        sample_format: hound::SampleFormat::Int,
    };

    let mut writer = WavWriter::create(file_path.as_ref(), spec)?;

    // Convert f32 samples to i16 for WAV
    for sample in samples {
        let sample_i16 = (sample * i16::MAX as f32) as i16;
        writer.write_sample(sample_i16)?;
    }

    writer.finalize()?;
    debug!("Saved WAV file: {:?}", file_path.as_ref());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn samples_read_back_as_written() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("piste.wav");
        let written: Vec<f32> = (0..1_000).map(|i| (i as f32 / 1_000.0) - 0.5).collect();
        save_wav_file(&path, &written).unwrap();
        let read = read_wav_samples(&path).unwrap();
        assert_eq!(read.len(), written.len());
        assert_eq!(read.capacity(), written.len());
        for (a, b) in read.iter().zip(&written) {
            assert!((a - b).abs() < 1e-3);
        }
    }
}
