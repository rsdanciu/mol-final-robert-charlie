import { h, icon } from '../core/dom.js';
import { isPlaceholder, PLACEHOLDER, VIDEO_RULES } from '../core/config.js';
import { captionsUrl, posterUrl, videoUrl } from '../core/paths.js';

/**
 * Plays one video step. Built for GitHub Pages hosting and page stability:
 *
 *  - Files are self-hosted in public/assets/videos (H.264 MP4, up to 720p, any shape, < 50 MB,
 *    "faststart" so playback can begin before the whole file arrives; GitHub
 *    Pages supports HTTP range requests, so seeking works).
 *  - The <video> is created with preload="none". Nothing downloads until
 *    activate() runs for the step the user has actually reached; then preload
 *    becomes "auto".
 *  - Only one video exists at a time. dispose() pauses it, removes its source
 *    and calls load(), which aborts the download and frees the decoder.
 *  - The Three.js render loop pauses (reason "video") when playback starts and
 *    resumes when the video ends or the step closes.
 *  - mustWatch: true → the step completes on "ended", and seeking past the
 *    furthest point already watched is blocked until then.
 *    mustWatch: false → the step is complete as soon as it opens.
 *  - A [PLACEHOLDER] file shows a placeholder frame and counts as complete, so
 *    testing is never blocked. A load error shows Retry and also counts as
 *    complete, so a network problem can never trap a user on a step.
 */
export class VideoPlayer {
  video = null;
  #listeners = [];
  #maxWatched = 0;
  #guardSeeking;

  constructor({ step, stepLabel, stage, wasComplete, onComplete }) {
    this.step = step;
    this.stepLabel = stepLabel;
    this.stage = stage;
    this.onComplete = onComplete;
    this.#guardSeeking = step.mustWatch === true && !wasComplete;
  }

  mount(container) {
    const frame = h('div', { class: 'video-frame' });
    this.status = h('div', { class: 'video-status', role: 'status' });
    container.append(frame, this.status);

    if (isPlaceholder(this.step.file)) {
      frame.classList.add('is-placeholder');
      frame.append(h('div', { class: 'video-placeholder' }, PLACEHOLDER));
      console.warn(`[video] Step "${this.stepLabel}" has no video file yet (${PLACEHOLDER}); it counts as complete so testing is not blocked.`);
      this.onComplete();
      return;
    }

    const video = h('video', {
      class: 'video',
      preload: 'none',
      controls: true,
      playsinline: true,
      disablepictureinpicture: true,
      controlslist: 'nodownload',
    });
    if (!isPlaceholder(this.step.poster)) video.poster = posterUrl(this.step.poster);
    if (!isPlaceholder(this.step.captions)) {
      const track = h('track', { kind: 'captions', src: captionsUrl(this.step.captions), srclang: 'en', label: 'English', default: true });
      this.#on(track, 'error', () => console.warn(`[video] Captions for "${this.stepLabel}" could not be loaded: ${track.src}`));
      video.append(track);
    }
    frame.append(video);
    this.video = video;

    // Size the frame to the video's own shape (portrait phone clips included).
    this.#on(video, 'loadedmetadata', () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        frame.style.setProperty('--video-ar', (video.videoWidth / video.videoHeight).toFixed(4));
      }
    });

    this.#on(video, 'play', () => this.stage.pause('video'));
    this.#on(video, 'ended', () => {
      this.stage.resume('video');
      this.#guardSeeking = false;
      this.onComplete();
    });
    this.#on(video, 'timeupdate', () => {
      const t = video.currentTime;
      if (!video.seeking && t > this.#maxWatched && t - this.#maxWatched < 2) this.#maxWatched = t;
    });
    this.#on(video, 'seeking', () => {
      if (this.#guardSeeking && video.currentTime > this.#maxWatched + VIDEO_RULES.seekTolerance) {
        video.currentTime = this.#maxWatched;
      }
    });
    this.#on(video, 'error', () => this.#showError());
  }

  /** Called once the user is on this step: switch preload on and start loading. */
  activate() {
    if (!this.video) return;
    this.video.preload = 'auto';
    this.video.src = videoUrl(this.step.file);
    this.video.load();
  }

  dispose() {
    for (const [target, type, fn] of this.#listeners) target.removeEventListener(type, fn);
    this.#listeners = [];
    if (this.video) {
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.load(); // aborts any download and releases the decoder
      this.video.remove();
      this.video = null;
    }
    this.stage.resume('video');
  }

  #showError() {
    const code = this.video?.error?.code ?? '?';
    console.error(`[video] Step "${this.stepLabel}": could not play ${videoUrl(this.step.file)} (media error ${code}).`);
    this.stage.resume('video');
    this.status.replaceChildren(
      icon('alert'),
      h('span', {}, 'This video could not be loaded.'),
      h('button', { class: 'glass-btn btn-sm', onClick: () => this.#retry() }, 'Retry'),
    );
    this.status.classList.add('is-error');
    this.onComplete();
  }

  #retry() {
    this.status.replaceChildren();
    this.status.classList.remove('is-error');
    this.video?.load();
  }

  #on(target, type, fn) {
    target.addEventListener(type, fn);
    this.#listeners.push([target, type, fn]);
  }
}
