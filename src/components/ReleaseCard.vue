<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { formatRelative, parseJSON } from 'date-fns';
import {
  allReleasesURL,
  getSpecificDLLink,
  type ReleaseSummary,
  type UserOS,
} from '../lib/releases';

const props = defineProps<{
  release?: ReleaseSummary;
  dateTextRelative?: string;
  dateTextAbsolute?: string;
}>();

const userOS = ref<UserOS | undefined>(undefined);
const relativeDate = ref(props.dateTextRelative ?? '');

// The label block only shows when the release has a name — same rule as the
// pre-migration component.
const shownRelease = computed(() =>
  props.release && props.release.name ? props.release : undefined);

const notesHTML = computed(() => shownRelease.value?.bodyHTML.trim() ?? '');

const specificDLLink = computed(() =>
  props.release && userOS.value
    ? getSpecificDLLink(props.release.assets, props.release.tagName.slice(1), userOS.value)
    : undefined);

const downloadTitle = computed(() =>
  `Download${props.release?.name ? ` v${props.release.name}` : ''} for ${userOS.value}`);

onMounted(() => {
  const ua = window.navigator.userAgent;
  if (ua.indexOf('Mac') >= 0) {
    userOS.value = 'macOS';
  } else if (ua.indexOf('Windows') >= 0) {
    userOS.value = 'Windows';
  } else if (ua.indexOf('Ubuntu') >= 0 || ua.indexOf('Linux') >= 0) {
    userOS.value = 'Ubuntu Linux';
  }
  if (props.release?.publishedAt) {
    relativeDate.value = formatRelative(parseJSON(props.release.publishedAt), new Date());
  }
});
</script>

<template>
  <div>
    <a
      v-if="userOS && specificDLLink"
      class="btn"
      :href="specificDLLink"
      :title="downloadTitle"
    ><svg class="svg-inline--fa fa-download" aria-hidden="true" focusable="false" role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path fill="currentColor" d="M216 0h80c13.3 0 24 10.7 24 24v168h87.7c17.8 0 26.7 21.5 14.1 34.1L269.7 378.3c-7.5 7.5-19.8 7.5-27.3 0L90.1 226.1c-12.6-12.6-3.7-34.1 14.1-34.1H192V24c0-13.3 10.7-24 24-24zm296 376v112c0 13.3-10.7 24-24 24H24c-13.3 0-24-10.7-24-24V376c0-13.3 10.7-24 24-24h146.7l49 49c20.1 20.1 52.5 20.1 72.6 0l49-49H488c13.3 0 24 10.7 24 24zm-124 88c0-11-9-20-20-20s-20 9-20 20 9 20 20 20 20-9 20-20zm64 0c0-11-9-20-20-20s-20 9-20 20 9 20 20 20 20-9 20-20z"/></svg>{{ '\u2002' }}Download Paneron Desktop for {{ userOS }}</a>
    <a v-else class="btn" :href="allReleasesURL">Download Paneron Desktop</a>
    <div class="release-label">
      <span style="white-space: nowrap">
        <template v-if="shownRelease">
          <strong>{{ shownRelease.name }}</strong>{{ '\u2003\u2022\u2003' }}
          <time v-if="shownRelease.publishedAt" :datetime="shownRelease.publishedAt">{{ relativeDate }}{{ '\u2003\u2022\u2003' }}{{ dateTextAbsolute }}</time>
        </template>
      </span>
      <div v-if="notesHTML" class="release-body" v-html="notesHTML"></div>
      <br v-else />
      <a :href="allReleasesURL"><svg class="svg-inline--fa fa-github" aria-hidden="true" focusable="false" role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 496 512"><path fill="currentColor" d="M165.9 397.4c0 2-2.3 3.6-5.2 3.6-3.3.3-5.6-1.3-5.6-3.6 0-2 2.3-3.6 5.2-3.6 3-.3 5.6 1.3 5.6 3.6zm-31.1-4.5c-.7 2 1.3 4.3 4.3 4.9 2.6 1 5.6 0 6.2-2s-1.3-4.3-4.3-5.2c-2.6-.7-5.5.3-6.2 2.3zm44.2-1.7c-2.9.7-4.9 2.6-4.6 4.9.3 2 2.9 3.3 5.9 2.6 2.9-.7 4.9-2.6 4.6-4.6-.3-1.9-3-3.2-5.9-2.9zM244.8 8C106.1 8 0 113.3 0 252c0 110.9 69.8 205.8 169.5 239.2 12.8 2.3 17.3-5.6 17.3-12.1 0-6.2-.3-40.4-.3-61.4 0 0-70 15-84.7-29.8 0 0-11.4-29.1-27.8-36.6 0 0-22.9-15.7 1.6-15.4 0 0 24.9 2 38.6 25.8 21.9 38.6 58.6 27.5 72.9 20.9 2.3-16 8.8-27.1 16-33.7-55.9-6.2-112.3-14.3-112.3-110.5 0-27.5 7.6-41.3 23.6-58.9-2.6-6.5-11.1-33.3 2.6-67.9 20.9-6.5 69 27 69 27 20-5.6 41.5-8.5 62.8-8.5s42.8 2.9 62.8 8.5c0 0 48.1-33.6 69-27 13.7 34.7 5.2 61.4 2.6 67.9 16 17.7 25.8 31.5 25.8 58.9 0 96.5-58.9 104.2-114.8 110.5 9.2 7.9 17 22.9 17 46.4 0 33.7-.3 75.4-.3 83.6 0 6.5 4.6 14.4 17.3 12.1C428.2 457.8 496 362.9 496 252 496 113.3 383.5 8 244.8 8zM97.2 352.9c-1.3 1-1 3.3.7 5.2 1.6 1.6 3.9 2.3 5.2 1 1.3-1 1-3.3-.7-5.2-1.6-1.6-3.9-2.3-5.2-1zm-10.8-8.1c-.7 1.3.3 2.9 2.3 3.9 1.6 1 3.6.7 4.3-.7.7-1.3-.3-2.9-2.3-3.9-2-.6-3.6-.3-4.3.7zm32.4 35.6c-1.6 1.3-1 4.3 1.3 6.2 2.3 2.3 5.2 2.6 6.5 1 1.3-1.3.7-4.3-1.3-6.2-2.2-2.3-5.2-2.6-6.5-1zm-11.4-14.7c-1.6 1-1.6 3.6 0 5.9 1.6 2.3 4.3 3.3 5.6 2.3 1.6-1.3 1.6-3.9 0-6.2-1.4-2.3-4-3.3-5.6-2z"/></svg>{{ '\u2002' }}Read all release notes</a>
    </div>
  </div>
</template>
